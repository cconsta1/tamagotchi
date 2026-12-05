import EventEmitter from '../../Utils/EventEmitter.js'

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

// Pure game logic, no three.js, so it runs in Node tests
// Gets its config passed in instead of reaching for Experience, which imports three
export default class PetState extends EventEmitter
{
    constructor(config)
    {
        super()

        this.config = config

        // Reused every frame, no garbage
        this.rates = {}
        this.rounded = {}
        this.mood = { sad: 0, angry: 0, surprised: 0 }

        this.reset()
    }

    reset()
    {
        const statsConfig = this.config.stats

        this.stats = { ...statsConfig.start }
        this.alive = true
        this.sleeping = false
        this.age = 0
        this.stageIndex = 0
        this.care = this.config.care.start
        this.neglect = 0
        this.neglectWarned = false
        this.surprise = 0
        this.anger = 0

        // Low stat warnings, re-armed once the stat recovers
        this.lowFlags = {}
        for(const name of statsConfig.names)
        {
            this.lowFlags[name] = false
        }

        this.storeRounded()
        this.trigger('change')
    }

    /**
     * Simulation
     */
    // Advance by delta seconds, messCount speeds up Shine loss
    update(delta, messCount = 0)
    {
        if(!this.alive)
        {
            return
        }

        this.decay(delta, messCount)
        this.updateNeglect(delta)
        if(!this.alive)
        {
            return
        }

        this.updateCare(delta)
        this.updateAge(delta)
        this.updateMoodFade(delta)
        this.checkLow()
        this.checkChange()
    }

    // Rates for this frame, including how low stats drag others down
    getRates(messCount = 0)
    {
        const config = this.config.stats
        const rates = this.rates
        for(const name of config.names)
        {
            rates[name] = config.decay[name]
        }

        rates.shine += messCount * config.messShineDrain
        if(this.stats.charge < config.low)
        {
            rates.joy *= config.lowChargeJoy
        }
        if(this.stats.fuel < config.low)
        {
            rates.joy *= config.lowFuelJoy
            rates.charge *= config.lowFuelCharge
        }
        if(this.stats.shine < config.low)
        {
            rates.joy *= config.lowShineJoy
        }

        // Asleep: Charge refills, everything else slows down
        if(this.sleeping)
        {
            for(const name of config.names)
            {
                rates[name] *= config.sleepDecay
            }
            rates.charge = - config.sleepCharge
        }

        return rates
    }

    decay(delta, messCount, floor = 0)
    {
        const rates = this.getRates(messCount)
        for(const name of this.config.stats.names)
        {
            const value = this.stats[name] - rates[name] * delta

            // A floor only ever stops decay, it never raises a stat
            this.stats[name] = clamp(value, Math.min(floor, this.stats[name]), this.config.stats.max)
        }
    }

    // Fuel or Charge stuck at zero long enough is fatal
    updateNeglect(delta)
    {
        const config = this.config.neglect
        const starving = this.stats.fuel <= 0 || this.stats.charge <= 0

        if(starving)
        {
            this.neglect += delta
        }
        else
        {
            this.neglect = Math.max(0, this.neglect - delta * config.recoverRate)
        }

        if(starving && !this.neglectWarned && this.neglect >= config.warnAfter)
        {
            this.neglectWarned = true
            this.trigger('neglectWarning')
        }
        else if(this.neglect === 0)
        {
            this.neglectWarned = false
        }

        // Only fatal while still starving
        if(starving && this.neglect >= config.deathAfter)
        {
            this.die()
        }
    }

    // Slow moving average of the four stats
    updateCare(delta)
    {
        const factor = Math.min(1, this.config.care.smoothing * delta)
        this.care += (this.getAverage() - this.care) * factor
    }

    updateAge(delta)
    {
        this.age += delta

        // Grow up when the next stage's age and care requirements are both met
        const next = this.config.stages[this.stageIndex + 1]
        if(next && this.age >= next.minAge && this.care >= next.minCare)
        {
            this.stageIndex++
            this.trigger('evolve', [next.name])
        }
    }

    updateMoodFade(delta)
    {
        this.surprise = Math.max(0, this.surprise - delta * this.config.mood.surpriseFade)
        this.anger = Math.max(0, this.anger - delta * this.config.mood.angerFade)
    }

    checkLow()
    {
        const config = this.config.stats
        for(const name of config.names)
        {
            if(!this.lowFlags[name] && this.stats[name] < config.low)
            {
                this.lowFlags[name] = true
                this.trigger('low', [name])
            }
            else if(this.lowFlags[name] && this.stats[name] > config.lowReset)
            {
                this.lowFlags[name] = false
            }
        }
    }

    // Only tell listeners when a displayed (rounded) value changes
    // 'change' only when a whole number moves, which is what the HUD shows
    checkChange()
    {
        for(const name of this.config.stats.names)
        {
            if(Math.round(this.stats[name]) !== this.rounded[name])
            {
                this.storeRounded()
                this.trigger('change')
                return
            }
        }
    }

    storeRounded()
    {
        for(const name of this.config.stats.names)
        {
            this.rounded[name] = Math.round(this.stats[name])
        }
    }

    /**
     * Actions
     */
    // Add (or remove) points, e.g. { fuel: 35 } or { joy: 25, charge: - 6 }
    apply(changes)
    {
        if(!this.alive)
        {
            return false
        }

        for(const name in changes)
        {
            this.stats[name] = clamp(this.stats[name] + changes[name], 0, this.config.stats.max)
        }

        this.checkLow()
        this.checkChange()
        return true
    }

    setStat(name, value)
    {
        this.stats[name] = clamp(value, 0, this.config.stats.max)
        this.checkLow()
        this.checkChange()
    }

    setSleeping(sleeping)
    {
        this.sleeping = sleeping
    }

    startle(amount = 1)
    {
        this.surprise = Math.min(1, this.surprise + amount)
    }

    annoy(amount = 0.5)
    {
        this.anger = Math.min(1, this.anger + amount)
    }

    evolve()
    {
        const next = this.config.stages[this.stageIndex + 1]
        if(!next || !this.alive)
        {
            return false
        }

        // Jump the requirements so the normal path handles it
        this.age = Math.max(this.age, next.minAge)
        this.care = Math.max(this.care, next.minCare)
        this.updateAge(0)
        return true
    }

    die()
    {
        if(!this.alive)
        {
            return
        }

        this.alive = false
        this.sleeping = false
        this.trigger('death')
    }

    /**
     * Read
     */
    getAverage()
    {
        const names = this.config.stats.names
        let sum = 0
        for(const name of names)
        {
            sum += this.stats[name]
        }
        return sum / names.length
    }

    getStage()
    {
        return this.config.stages[this.stageIndex]
    }

    // Face targets from 0 to 1
    getMood()
    {
        const lowest = Math.min(this.stats.fuel, this.stats.joy, this.stats.charge)
        const sadBelow = this.config.mood.sadBelow

        const mood = this.mood
        mood.sad = this.alive ? clamp((sadBelow - lowest) / sadBelow, 0, 1) : 1
        mood.angry = this.anger
        mood.surprised = this.surprise
        return mood
    }

    /**
     * Save
     */
    serialize()
    {
        return {
            stats: { ...this.stats },
            stage: this.stageIndex,
            age: this.age,
            care: this.care,
            neglect: this.neglect,
            alive: this.alive,
            sleeping: this.sleeping
        }
    }

    load(data)
    {
        for(const name of this.config.stats.names)
        {
            if(typeof data.stats?.[name] === 'number')
            {
                this.stats[name] = clamp(data.stats[name], 0, this.config.stats.max)
            }
        }
        this.stageIndex = clamp(data.stage ?? 0, 0, this.config.stages.length - 1)
        this.age = data.age ?? 0
        this.care = data.care ?? this.config.care.start
        this.neglect = data.neglect ?? 0
        this.alive = data.alive ?? true
        this.sleeping = data.sleeping ?? false

        this.storeRounded()
        this.trigger('change')
    }

    // Time away: slow decay, no ageing, no neglect, and never below the floor
    applyOffline(seconds)
    {
        if(!this.alive || seconds <= 0)
        {
            return 0
        }

        const config = this.config.offline
        const effective = Math.min(seconds, config.maxSeconds) * config.rate
        this.decay(effective, 0, config.floor)

        this.checkLow()
        this.checkChange()
        return effective
    }
}
