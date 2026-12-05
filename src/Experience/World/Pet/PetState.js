import EventEmitter from '../../Utils/EventEmitter.js'

// Pure game logic, no three.js, so it can run in Node tests
export default class PetState extends EventEmitter
{
    constructor(config)
    {
        super()

        this.config = config

        this.reset()
    }

    reset()
    {
        this.battery = this.config.battery.max
        this.alive = true
        this.lowNotified = false
        this.lastRounded = Math.round(this.battery)

        this.trigger('change')
    }

    // Advance the simulation, delta in seconds
    update(delta)
    {
        if(!this.alive)
        {
            return
        }

        this.setBattery(this.battery - this.config.battery.drainPerSecond * delta)

        if(this.battery <= 0)
        {
            this.alive = false
            this.lowNotified = false
            this.trigger('death')
        }
    }

    feed()
    {
        if(!this.alive)
        {
            return
        }

        this.setBattery(this.config.battery.max)
    }

    setBattery(value)
    {
        this.battery = Math.min(Math.max(value, 0), this.config.battery.max)

        // Low battery warning, with a little hysteresis
        if(this.alive && !this.lowNotified && this.battery <= this.config.battery.lowThreshold)
        {
            this.lowNotified = true
            this.trigger('low')
        }
        else if(this.lowNotified && this.battery > this.config.battery.lowReset)
        {
            this.lowNotified = false
        }

        // Only tell listeners when the displayed value changes
        const rounded = Math.round(this.battery)
        if(rounded !== this.lastRounded)
        {
            this.lastRounded = rounded
            this.trigger('change')
        }
    }
}
