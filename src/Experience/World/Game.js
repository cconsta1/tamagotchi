import gsap from 'gsap'
import Experience from '../Experience.js'
import EventEmitter from '../Utils/EventEmitter.js'
import { FOODS, LABELS, nameOf } from '../Art/Art.js'
import PetState from './Pet/PetState.js'
import Hand from './Hand.js'
import Egg from './Egg.js'
import Storm from './MiniGame/Storm.js'

const LOW_HINTS = {
    tummy: 'Rumble rumble. Peel a snack and slap it on.',
    fun: 'Bored! Throw the ball, or grab a sound word.',
    clean: 'A bit whiffy. Rub it with the soap.',
    rest: 'So sleepy. Stick the moon in the sky.'
}
const NEED_HINTS = {
    tummy: 'Tummy: slap a snack on it. It turns into what it eats.',
    fun: 'Fun: throw the ball at it, or pet it.',
    clean: 'Clean: rub it with the soap, and peel up any mess.',
    rest: 'Rest: stick the moon in the sky at bedtime.'
}
const SHOUTS = ['boom', 'rawr', 'slap', 'boom', 'boing']

const random = (min, max) => min + Math.random() * (max - min)

// The rules: what happens when a sticker lands on something
// States: 'egg', 'alive', 'storm' (the mini-game) and 'dead' (it came unstuck)
export default class Game extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.config = this.experience.config
        this.debug = this.experience.debug
        this.sound = this.experience.sound
        this.storage = this.experience.storage
        this.pointer = this.experience.pointer
        this.camera = this.experience.camera
        this.ui = this.experience.ui
        this.world = this.experience.world

        const { stage, sheet, words, pet, friends, clouds, mess, props, particles } = this.world
        this.stage = stage
        this.sheet = sheet
        this.words = words
        this.pet = pet
        this.friends = friends
        this.clouds = clouds
        this.mess = mess
        this.props = props
        this.particles = particles

        // Setup
        this.state = 'egg'
        this.look = { body: 'none', top: 'none' }
        this.found = new Set()
        this.bestScore = 0
        this.timeScale = 1
        this.saveTimer = this.config.storage.interval
        this.calls = new Set()
        this.meal = null
        this.craving = null
        this.cravingTimer = 5
        this.growlTimer = 2
        this.snoreTimer = 1
        this.wash = 0
        this.washSlot = null
        this.scrub = { x: 0, y: 0, active: false, bubbles: 0, word: 0 }
        this.rubbed = 0
        this.rubs = 0
        this.pokes = 0
        this.pokeTimer = 0
        this.landWord = 0
        this.target = { x: 0, y: 0, radius: 0 }
        this.petState = new PetState(this.config)

        // Topmost first, the way they are drawn
        this.hand = new Hand([this.sheet, this.mess, this.pet, this.words, this.props, this.friends, this.clouds])
        this.hand.onCursor = (cursor) =>
        {
            this.trigger('cursor', [cursor])
        }

        this.setActions()
        this.setPetState()
        this.setSheet()
        this.setPet()
        this.setWords()
        this.setMess()
        this.setProps()
        this.setScenery()
        this.setDebug()

        // Listeners in the UI attach on World's 'ready', so the first state waits a tick
        this.world.on('ready.game', () =>
        {
            this.load()
        })
    }

    // Delays on our clock, all forgotten on destroy
    delay(seconds, callback)
    {
        const call = gsap.delayedCall(seconds, () =>
        {
            this.calls.delete(call)
            callback()
        })
        this.calls.add(call)
        return call
    }

    /**
     * From the UI
     */
    setActions()
    {
        this.actions = {
            start: () => this.sound.play('pop'), // Proof that the sound is on
            peelEgg: () => this.egg?.poke(),
            pet: () => this.poke(this.pet.x, this.pet.headY),
            revive: () => this.press(),
            lob: () => this.lob(),
            stopStorm: () => this.storm?.phase === 'play' && this.storm.finish(false),
            stormAgain: () => this.replayStorm(),
            stormDone: () => this.endStorm(),
            toggleMute: () => this.toggleMute()
        }

        // Tapping a badge asks what that need wants
        for(const name of this.config.stats.names)
        {
            this.actions[`ask-${name}`] = () => this.say(NEED_HINTS[name])
        }

        this.ui.on('action.game', (name) =>
        {
            const slot = this.sheet.getSlot(name)
            if(slot)
            {
                this.use(slot)
                return
            }
            this.actions[name]?.()
        })
    }

    /**
     * Stats
     */
    setPetState()
    {
        this.petState.on('change', () =>
        {
            this.trigger('statsChange', [this.petState.rounded])
        })
        this.petState.on('low', (name) =>
        {
            this.say(LOW_HINTS[name])
        })
        this.petState.on('neglectWarning', () =>
        {
            this.say('Its glue is giving out! It needs food and sleep now.')
        })
        this.petState.on('evolve', (stage) =>
        {
            this.grow(stage)
        })
        this.petState.on('death', () =>
        {
            this.comeUnstuck()
        })
    }

    grow(stage)
    {
        this.sound.voice = this.config.sound.voice[stage]
        this.pet.setSize(this.petState.getStage().scale)
        this.pet.cheer(1.6)
        this.pet.blaze(0.8)
        this.sound.play('levelUp')
        this.shout('rawr', { scale: 1.25, velocityY: 7 })
        this.particles.emit('star', this.pet.x, this.pet.middleY, 14)
        this.say(stage === 'adult' ? 'All grown up!' : 'It got bigger!')
        this.save()
    }

    /**
     * Sheet
     */
    setSheet()
    {
        this.sheet.on('grab', () =>
        {
            this.sound.play('print', { volume: 2 })
        })
        this.sheet.on('peel', (progress) =>
        {
            this.sound.peel(progress)
        })
        this.sheet.on('settle', () =>
        {
            this.sound.play('print')
        })
        this.sheet.on('printed', () =>
        {
            this.sound.play('print')
        })
        this.sheet.on('off', (name) =>
        {
            this.sound.play('peel')
            this.scrub.active = false
            if(name !== 'soap' && this.state === 'alive')
            {
                this.pet.setFace('wow', 0.5)
            }
        })
        this.sheet.on('carry', (slot, x, y) =>
        {
            this.pet.watch.set(x, y)
            if(slot.name === 'soap')
            {
                this.scrubAt(x, y)
            }
        })
        this.sheet.on('drop', (slot, x, y, velocityX, velocityY) =>
        {
            this.drop(slot, x, y, velocityX, velocityY)
        })
        this.sheet.on('use', (slot) =>
        {
            this.use(slot)
        })
    }

    // Why a sticker cannot be used right now, or null
    refuse()
    {
        if(this.state === 'dead')
        {
            return 'It came unstuck. Rub it to press it back on.'
        }
        return this.state === 'alive' ? null : ''
    }

    // Tapped: the sticker finds its own way
    use(slot)
    {
        const reason = this.refuse()
        if(reason !== null || !slot.sticker || slot.sticker.held)
        {
            if(reason)
            {
                this.say(reason)
            }
            return
        }

        const { name } = slot
        if(FOODS.includes(name))
        {
            this.feed(name, this.sheet.take(slot))
        }
        else if(name === 'soap')
        {
            this.startWash(slot)
        }
        else if(name === 'ball')
        {
            const side = this.pet.x > 0 ? - 1 : 1
            this.throwBall(slot, this.pet.x + side * 2, this.stage.play.top - 1.6, - side * 3.2, 1)
        }
        else if(name === 'moon')
        {
            const { play } = this.stage
            this.hangMoon(slot, play.right * 0.55, play.top - (play.top - play.bottom) * 0.27)
        }
        else if(name === 'storm')
        {
            this.startStorm()
        }
    }

    // Let go of: it depends on what is underneath
    drop(slot, x, y, velocityX, velocityY)
    {
        const { name } = slot
        const { play } = this.stage
        const overSheet = this.stage.layout.side ? x > play.right : y < play.bottom
        const near = this.pet.isNear(x, y)
        const reason = this.refuse()
        this.scrub.active = false

        if(reason !== null || name === 'soap' || (overSheet && !near && velocityY < 4))
        {
            this.sheet.putBack(slot)
            this.sound.play('slap', { volume: 0.4, pitch: 1.4 })
            if(reason)
            {
                this.say(reason)
            }
            return
        }

        if(name === 'ball')
        {
            this.throwBall(slot, x, y, velocityX, velocityY)
        }
        else if(name === 'moon')
        {
            this.hangMoon(slot, x, Math.max(y, this.stage.groundAt(x) + 1.6))
        }
        else if(name === 'storm')
        {
            this.sheet.putBack(slot)
            this.startStorm()
        }
        else if(near)
        {
            this.feed(name, this.sheet.take(slot))
        }
        else
        {
            this.leaveSnack(slot, x, y)
        }
    }

    /**
     * Meals: you are what you eat
     */
    // Stuck on the scenery. The pet will come and get it
    leaveSnack(slot, x, y)
    {
        const { play } = this.stage
        const waiting = this.props.find('food')
        if(waiting)
        {
            this.props.take(waiting).destroy()
        }
        const inside = Math.max(play.left + 0.7, Math.min(play.right - 0.7, x))
        this.props.add('food', this.sheet.take(slot), inside, Math.max(play.bottom + 0.6, Math.min(play.top - 0.8, y)), 0.72)
        this.slap(inside, y)
        this.wake()
        this.pet.setFace('wow', 0.6)
    }

    chaseSnack()
    {
        const snack = this.props.find('food')
        if(!snack || snack.sticker.held || this.meal)
        {
            return
        }

        const { x, y } = snack.sticker.group.position
        this.pet.watch.set(x, y)
        if(this.pet.activity === 'air' && this.pet.isNear(x, y, 1.1))
        {
            this.feed(snack.name, this.props.take(snack))
        }
        else if(this.pet.purpose !== 'snack' && (this.pet.activity === 'idle' || this.pet.activity === 'walk'))
        {
            this.pet.goTo(x, 'snack')
        }
    }

    // Under the snack: bite it, or jump for it
    reachSnack()
    {
        const snack = this.props.find('food')
        if(!snack || snack.sticker.held)
        {
            return
        }

        const height = snack.sticker.group.position.y - this.pet.middleY
        if(height < 0.9)
        {
            this.feed(snack.name, this.props.take(snack))
            return
        }
        this.pet.hop(Math.min(16, Math.sqrt(2 * 16 * (height + 0.3))))
        this.pet.setFace('yell', 0.6)
        this.sound.play('boing')
        if(height > this.config.pet.jumpReach)
        {
            this.shout('boing', { velocityY: 3 })
        }
    }

    feed(food, sticker)
    {
        this.finishMeal() // Still chewing? Gulp
        this.wake()
        this.pet.stop()

        sticker.group.position.z = this.config.pet.mouthZ
        gsap.killTweensOf(sticker.group.position)
        gsap.killTweensOf(sticker.group.scale)
        this.meal = { food, sticker, clock: 0, phase: 'fly', fromX: sticker.group.position.x, fromY: sticker.group.position.y, scale: sticker.group.scale.x }
        this.meal.flight = Math.min(0.4, 0.08 + Math.hypot(this.pet.x - this.meal.fromX, this.pet.middleY - this.meal.fromY) * 0.05)
        sticker.flatten()
    }

    updateMeal(delta)
    {
        const { meal, pet } = this
        if(!meal)
        {
            return
        }

        meal.clock += delta
        const { sticker } = meal
        const mouthX = pet.x
        const mouthY = pet.middleY - 0.1
        if(meal.phase === 'fly')
        {
            const progress = Math.min(1, meal.clock / meal.flight)
            const arc = Math.sin(progress * Math.PI) * 0.9
            sticker.group.position.x = meal.fromX + (mouthX - meal.fromX) * progress
            sticker.group.position.y = meal.fromY + (mouthY - meal.fromY) * progress + arc
            sticker.group.scale.setScalar(meal.scale + (0.8 - meal.scale) * progress)
            if(progress === 1)
            {
                meal.phase = 'stuck'
                meal.clock = 0
                sticker.setScale(0.8)
                sticker.slap((Math.random() - 0.5) * 0.4)
                pet.squish(1.1)
                pet.setFace('wow', 0.35)
                this.slap(mouthX, mouthY + 0.4)
                this.shout('slap', { velocityY: 6.5 })
            }
            return
        }

        sticker.group.position.x = mouthX
        sticker.group.position.y = mouthY
        if(meal.phase === 'stuck' && meal.clock > 0.45)
        {
            meal.phase = 'chew'
            pet.setFace('chew', 1)
            pet.nod(0.8)
            this.sound.speak('nom')
            if(this.found.has(this.getKey(this.getNextLook(meal.food))))
            {
                this.shout('nom', { velocityY: 4 }) // New stickers get a WOW instead
            }
            sticker.vanish()
        }
        else if(meal.phase === 'chew' && meal.clock > 1.1)
        {
            this.finishMeal()
        }
    }

    // The newest meal is worn on the head, the one before it becomes the body
    getNextLook(food)
    {
        return { body: this.look.top === 'none' ? food : this.look.top, top: food }
    }

    getKey({ body, top })
    {
        return `${body}-${top}`
    }

    finishMeal()
    {
        const { meal, pet } = this
        if(!meal)
        {
            return
        }
        this.meal = null
        meal.sticker.destroy()

        const { actions } = this.config
        const craved = this.craving === meal.food
        this.petState.apply(craved ? actions.craved : actions.feed)
        this.mess.queueDigest()

        this.look = this.getNextLook(meal.food)
        const key = this.getKey(this.look)
        const isNew = !this.found.has(key)
        this.found.add(key)
        pet.setLook(this.look.body, this.look.top)
        pet.blaze(isNew ? 0.7 : 0.4)
        pet.squish(- 0.7)
        this.particles.emit('star', pet.x, pet.middleY, isNew ? 14 : 5)
        this.inviteFriends()

        const name = nameOf(this.look.body, this.look.top)
        if(isNew)
        {
            pet.cheer(1.4)
            this.sound.play('found')
            this.sound.speak('wow', { volume: 0.7 })
            this.shout('wow', { velocityY: 7 })
            this.trigger('albumChange', [this.found])
            this.say(`New robot: ${name}!`)
        }
        else
        {
            pet.cheer(0.8)
            this.sound.play('pop')
            this.sound.speak('ah')
        }
        if(craved)
        {
            this.craving = null
            this.cravingTimer = random(...this.config.pet.cravingTime)
            this.props.forget()
            this.particles.emit('heart', pet.x, pet.headY, 7)
        }
        this.save()
    }

    // The last forms you found stay around to keep it company
    inviteFriends()
    {
        const current = this.getKey(this.look)
        this.friends.set([...this.found].filter((key) => key !== current).slice(- 2).reverse())
    }

    // It dreams of whatever would turn it into something new
    updateCraving(delta)
    {
        if(this.craving || this.meal)
        {
            return
        }
        this.cravingTimer -= delta
        if(this.cravingTimer > 0 || this.petState.stats.tummy > 88)
        {
            return
        }

        const unseen = FOODS.filter((food) => !this.found.has(this.getKey(this.getNextLook(food))))
        const choices = unseen.length ? unseen : FOODS
        this.craving = choices[Math.floor(Math.random() * choices.length)]
        this.props.think(this.craving)
        this.sound.speak('huh')
        this.pet.say(0.4)
        this.say(`It is dreaming of ${LABELS[this.craving]}.`)
    }

    /**
     * Soap
     */
    // Rubbing counts by distance, so scrub harder for a cleaner pet
    scrubAt(x, y)
    {
        const { scrub, pet } = this
        if(!scrub.active)
        {
            scrub.active = true
            scrub.x = x
            scrub.y = y
            return
        }

        const distance = Math.min(0.6, Math.hypot(x - scrub.x, y - scrub.y))
        scrub.x = x
        scrub.y = y
        if(distance < 0.01 || this.state !== 'alive' || !pet.isNear(x, y, 1.75))
        {
            return
        }

        this.wake()
        pet.stop()
        this.petState.apply({ clean: distance * this.config.pet.scrubPerUnit })
        scrub.bubbles += distance
        scrub.word += distance
        if(scrub.bubbles > 0.5)
        {
            scrub.bubbles = 0
            this.particles.emit('bubble', x, y, 1)
            pet.squish(0.25)
            pet.setFace('joy', 0.5)
        }
        if(scrub.word > 3.2)
        {
            scrub.word = 0
            this.shout('scrub', { velocityY: 4.5, life: 7 })
            this.sound.speak('scrub')
        }
    }

    // Tapped: it does the scrubbing, and picks up around the place
    startWash(slot)
    {
        this.washSlot = slot
        this.wash = 1.7
        slot.sticker.held = true
        slot.sticker.group.position.z = this.config.sticker.heldZ
        this.scrub.active = false
        this.scrub.word = 3
        this.sound.play('peel')
        for(const item of [...this.mess.items])
        {
            if(item.state === 'stuck')
            {
                this.mess.tap(item)
            }
        }
    }

    updateWash(delta)
    {
        if(this.wash <= 0)
        {
            return
        }

        this.wash -= delta
        const { position, scale } = this.washSlot.sticker.group
        const angle = this.wash * 11
        const blend = 1 - Math.exp(- delta * 14)
        position.x += (this.pet.x + Math.cos(angle) * 0.95 - position.x) * blend
        position.y += (this.pet.middleY + Math.sin(angle * 0.7) * 0.8 - position.y) * blend
        scale.setScalar(scale.x + (0.8 - scale.x) * blend)
        this.scrubAt(position.x, position.y)
        if(this.wash <= 0)
        {
            this.scrub.active = false
            this.washSlot.sticker.setScale(this.washSlot.scale)
            this.sheet.putBack(this.washSlot)
            this.washSlot = null
        }
    }

    /**
     * Ball and words
     */
    throwBall(slot, x, y, velocityX, velocityY)
    {
        this.sheet.take(slot, true).destroy()
        this.words.addBall(x, y, velocityX, velocityY)
        this.sound.play('pop', { pitch: 0.8 })
        this.wake()
    }

    setWords()
    {
        this.words.on('ballGone.game', () =>
        {
            this.sheet.restock('ball')
        })
        this.words.on('grab.game', (body) =>
        {
            this.sound.play(body.kind === 'ball' ? 'pop' : 'plip', { pitch: 1.2 })
        })
        this.words.on('throw.game', () =>
        {
            this.sound.play('pop', { pitch: 1.3, volume: 0.7 })
        })
        this.words.on('tap.game', (body) =>
        {
            if(body.kind === 'ball')
            {
                this.sound.play('boing')
                return
            }
            this.sound.speak(body.name)
        })
        this.words.on('bump.game', (body, speed) =>
        {
            const volume = Math.min(0.9, speed * 0.07)
            if(body.kind === 'ball')
            {
                this.sound.play('boing', { volume, pitch: 1.1 })
                return
            }
            this.sound.play('slap', { volume: volume * 0.6, pitch: 0.8 + Math.random() * 0.4 })
        })
        this.words.on('hit.game', (body, speed) =>
        {
            if(this.state === 'alive')
            {
                this.catch(body, speed)
            }
        })
    }

    // Something you threw lands on the pet
    catch(body, speed)
    {
        const { pet, config } = this
        const ball = body.kind === 'ball'
        this.petState.apply(ball ? config.actions.ball : config.actions.word)
        pet.squish(Math.min(1.3, speed * 0.12))
        pet.cheer(0.8)
        this.particles.emit(ball ? 'star' : 'heart', body.x, body.y, 4)
        this.sound.speak('hee')
        if(ball)
        {
            this.sound.play('boing')
            this.shout('boing', { velocityX: - body.velocityX * 0.3, velocityY: 5 })
        }
        else
        {
            this.sound.speak(body.name, { volume: 0.6, pitch: 1.2 })
        }
    }

    // Say it out loud, in solid letters
    shout(name, { velocityX = random(- 2.6, 2.6), velocityY = 5, scale = 1, life, float = false } = {})
    {
        const { pet } = this
        const limit = Math.max(0.5, this.stage.play.right - 1.1)
        const x = Math.max(- limit, Math.min(limit, pet.x + Math.sign(velocityX) * 0.5))
        return this.words.shout(name, x, Math.min(pet.headY + 0.35, this.stage.play.top - 0.6), { velocityX, velocityY, scale, life, float })
    }

    slap(x, y)
    {
        this.sound.play('slap')
        this.sound.speak('slap', { volume: 0.8 })
        this.particles.emit('star', x, y, 4)
        this.camera.shake(0.05)
    }

    /**
     * Pet
     */
    setPet()
    {
        this.pet.on('poke', (x, y) =>
        {
            this.poke(x, y)
        })
        this.pet.on('rub', (distance) =>
        {
            this.rub(Math.min(distance, 0.6))
        })
        this.pet.on('lift', () =>
        {
            this.finishMeal()
            this.sound.play('peel')
            this.sound.speak('peel')
            this.shout('peel', { velocityY: 4, life: 6 })
        })
        this.pet.on('letGo', () =>
        {
            this.sound.speak('ah')
        })
        this.pet.on('land', (speed) =>
        {
            if(speed < 3)
            {
                return
            }
            this.sound.play('slap', { volume: Math.min(1, speed * 0.08), pitch: 0.8 })
            if(speed > 7 && this.landWord <= 0 && this.state === 'alive')
            {
                this.landWord = 2.5
                this.shout('boing', { velocityY: 5 })
                this.sound.speak('boing')
                this.camera.shake(0.08)
                this.petState.apply({ fun: 2 })
            }
        })
        this.pet.on('arrive', (purpose) =>
        {
            if(purpose === 'snack')
            {
                this.reachSnack()
            }
        })
    }

    poke(x, y)
    {
        if(this.state === 'dead')
        {
            this.press()
            return
        }
        if(this.state !== 'alive')
        {
            return
        }

        const { pet, petState, config } = this
        pet.squish(0.8)
        if(petState.sleeping)
        {
            this.sound.play('plip', { volume: 0.5 })
            this.say('Shh. Peel the moon off the sky to wake it.')
            return
        }

        this.pokes++
        this.pokeTimer = config.pet.pokeWindow
        if(this.pokes > config.pet.pokeLimit)
        {
            this.pokes = 0
            petState.annoy(1)
            petState.apply({ fun: config.pet.annoyFun })
            pet.setFace('yell', 1.1)
            pet.hop(5)
            this.sound.speak('rawr')
            this.shout('rawr', { scale: 1.3, velocityY: 7 })
            this.camera.shake(0.12)
            return
        }

        petState.apply(config.actions.pet)
        pet.cheer(0.7)
        this.particles.emit('heart', x, y + 0.3, 2)
        this.sound.speak(Math.random() < 0.4 ? 'hee' : 'ah', { pitch: random(0.95, 1.2) })
    }

    // A finger strokes the pet while it cannot be lifted
    rub(distance)
    {
        this.rubbed += distance
        if(this.rubbed < 0.7)
        {
            return
        }
        this.rubbed = 0
        if(this.state === 'dead')
        {
            this.press()
        }
        else if(this.petState.sleeping)
        {
            this.petState.apply({ fun: 1 })
            this.particles.emit('heart', this.pet.x, this.pet.headY, 1)
        }
    }

    /**
     * Moon and sleep
     */
    hangMoon(slot, x, y)
    {
        if(this.petState.stats.rest > 92)
        {
            this.sheet.putBack(slot)
            this.pet.cheer(0.6)
            this.sound.speak('huh')
            this.say('Not sleepy yet!')
            return
        }
        this.finishMeal()
        this.props.add('moon', this.sheet.take(slot, true), x, y, 0.95)
        this.slap(x, y)
        this.sleep()
    }

    sleep()
    {
        this.petState.setSleeping(true)
        this.pet.sleep()
        this.stage.setScene('night')
        this.sound.setTune('night')
        this.snoreTimer = 1.4
        this.say('Good night. Peel off the moon to wake it.')
        this.save()
    }

    // Morning: the moon goes back to the sheet
    wake()
    {
        if(this.stage.sceneName !== 'night')
        {
            return
        }
        this.petState.setSleeping(false)
        this.pet.wake()
        this.pet.cheer(0.8)
        this.stage.setScene('day')
        this.sound.setTune('day')
        this.sound.speak('ah')
        const moon = this.props.find('moon')
        if(moon && !moon.sticker.held)
        {
            this.props.clear('moon')
            this.sheet.restock('moon')
        }
        this.save()
    }

    setProps()
    {
        this.props.on('grab', () =>
        {
            this.sound.play('print', { volume: 2 })
        })
        this.props.on('peel', (progress) =>
        {
            this.sound.peel(progress)
        })
        this.props.on('settle', () =>
        {
            this.sound.play('print')
        })
        this.props.on('off', (item) =>
        {
            this.sound.play('peel')
            if(item.kind === 'moon')
            {
                this.wake()
            }
        })
        this.props.on('stick', (item) =>
        {
            const { x, y } = item.sticker.group.position
            if(item.kind === 'moon')
            {
                this.props.clear('moon')
                this.sheet.restock('moon')
                this.sound.play('pop')
            }
            else if(item.kind === 'food' && this.state === 'alive' && this.pet.isNear(x, y))
            {
                this.feed(item.name, this.props.take(item))
            }
            else
            {
                this.slap(x, y)
            }
        })
        this.props.on('tap', (item) =>
        {
            if(item.kind === 'moon')
            {
                this.wake()
                return
            }
            item.sticker.slap(item.rotation)
            this.sound.play('boing', { volume: 0.5 })
        })
    }

    // The bits of the world that answer back
    setScenery()
    {
        this.friends.on('tap', (key) =>
        {
            this.sound.play('boing', { volume: 0.5 })
            this.sound.speak('hee', { volume: 0.6, pitch: 1.25 })
            this.say(nameOf(...key.split('-')))
        })
        this.clouds.on('tap', (x, y) =>
        {
            this.particles.emit('drop', x, y, 5)
            this.sound.play('plip')
        })
    }

    updateSleep(delta)
    {
        this.snoreTimer -= delta
        if(this.snoreTimer <= 0)
        {
            this.snoreTimer = this.config.pet.snoreTime
            this.shout('zzz', { velocityX: this.pet.x > 0 ? - 0.6 : 0.6, velocityY: 1, scale: 0.72, life: 4.5, float: true })
            this.sound.speak('zzz', { volume: 0.4 })
        }
        if(this.petState.stats.rest >= this.config.stats.max)
        {
            this.wake()
            this.say('Good morning!')
        }
    }

    /**
     * Mess
     */
    setMess()
    {
        this.mess.on('drop', (x, y) =>
        {
            this.shout('toot', { velocityY: 3.5, life: 7 })
            this.sound.speak('toot')
            this.pet.setFace('blink', 0.6)
            this.particles.emit('bubble', x, y + 0.3, 2)
        })
        this.mess.on('grab', () =>
        {
            this.sound.play('print', { volume: 2 })
        })
        this.mess.on('peel', (progress) =>
        {
            this.sound.peel(progress)
        })
        this.mess.on('settle', () =>
        {
            this.sound.play('print')
        })
        this.mess.on('off', (x, y) =>
        {
            this.sound.play('peel')
            this.petState.apply(this.config.actions.mess)
            this.particles.emit('star', x, y, 3)
        })
    }

    /**
     * Unstuck
     */
    comeUnstuck()
    {
        this.finishMeal()
        this.wake()
        this.rubs = 0
        this.rubbed = 0
        this.craving = null
        this.props.forget()
        this.pet.unstick()
        this.pet.autonomous = false
        this.sound.play('lose')
        this.sound.setTune(null)
        this.setState('dead')
        this.say('It came unstuck. Rub it to press it back on.')
        this.save()
    }

    press()
    {
        if(this.state !== 'dead')
        {
            return
        }
        this.rubs++
        const amount = this.rubs / this.config.neglect.rubs
        this.pet.press(amount)
        this.slap(this.pet.x, this.pet.middleY)
        this.shout(amount < 1 ? 'scrub' : 'slap', { velocityY: 5 })
        if(amount < 1)
        {
            return
        }

        this.petState.revive()
        this.pet.autonomous = true
        this.pet.cheer(1.4)
        this.sound.play('found')
        this.sound.setTune('day')
        this.setState('alive')
        this.say('Good as new!')
        this.save()
    }

    /**
     * Storm
     */
    startStorm()
    {
        const { minRest } = this.config.storm
        if(this.petState.stats.rest < minRest)
        {
            this.sound.speak('zzz', { volume: 0.6 })
            this.say('Too tired to shout. Let it sleep first.')
            return
        }

        this.finishMeal()
        this.wake()
        this.props.forget()
        this.craving = null
        this.words.clear()
        this.pet.autonomous = false
        this.pet.goTo(0, 'storm')
        this.sheet.setHidden(true)
        this.friends.setHidden(true)
        this.clouds.setHidden(true)
        this.stage.setScene('storm')
        this.sound.play('thunder')
        this.sound.setTune('storm')
        this.setState('storm')
        this.createStorm()
        this.say('Throw the words at the cloud!')
    }

    createStorm()
    {
        this.storm = new Storm()
        this.storm.on('start', () =>
        {
            this.sound.speak('rawr')
        })
        this.storm.on('shout', () =>
        {
            const name = SHOUTS[Math.floor(Math.random() * SHOUTS.length)]
            this.pet.squish(0.7)
            this.pet.setFace('yell', 0.45)
            this.sound.speak(name, { volume: 0.8 })
            this.shout(name, { velocityX: random(1.2, 2.6) * (Math.random() < 0.5 ? - 1 : 1), velocityY: 4, scale: 1.05, life: 9 })
        })
        this.storm.on('lob', () =>
        {
            this.sound.play('pop', { pitch: 1.3 })
        })
        this.storm.on('hit', (x, y, combo) =>
        {
            this.sound.play('boing', { pitch: 0.8 + Math.min(combo, 8) * 0.08 })
            this.sound.speak('boom', { volume: 0.7 })
            this.particles.emit('star', x, y, 6)
            this.camera.shake(0.12)
        })
        this.storm.on('splash', (x, y, body) =>
        {
            this.particles.emit('drop', x, y, body ? 4 : 1)
            this.sound.play('plip', { volume: body ? 1 : 0.35 })
        })
        this.storm.on('hud', (hud) =>
        {
            this.trigger('miniGameHud', [hud])
        })
        this.storm.on('end', (result) =>
        {
            this.scoreStorm(result)
        })
    }

    // Tap a word, or press Space, and the pet lobs the nearest one
    lob()
    {
        const body = this.storm?.phase === 'play' ? this.words.nearest(this.pet.x, this.pet.middleY) : null
        if(body)
        {
            this.storm.lob(body)
        }
    }

    scoreStorm(result)
    {
        const { funBase, funPerPoint, funMax, cost } = this.config.storm
        const best = result.score > this.bestScore
        this.bestScore = Math.max(this.bestScore, result.score)
        this.petState.apply({ ...cost, fun: Math.min(funMax, funBase + result.score * funPerPoint) })
        this.words.clear()
        this.hand.drop()
        result.won ? this.pet.cheer(2) : this.pet.setFace('sad', 2)
        this.sound.setTune(null)
        this.sound.play(result.won ? 'win' : 'lose')
        if(result.won)
        {
            this.particles.emit('star', this.storm.target.x, this.storm.target.y, 16)
        }
        this.save()
        this.delay(1.1, () =>
        {
            this.trigger('miniGameEnd', [{ ...result, best: this.bestScore, isBest: best && result.score > 0 }])
        })
    }

    replayStorm()
    {
        if(this.storm?.phase !== 'done')
        {
            return
        }
        if(this.petState.stats.rest < this.config.storm.minRest)
        {
            this.endStorm()
            this.say('Too tired for another. Let it sleep first.')
            return
        }
        this.storm.destroy()
        this.sound.setTune('storm')
        this.createStorm()
    }

    endStorm()
    {
        if(this.storm?.phase !== 'done')
        {
            return
        }
        this.storm.destroy()
        this.storm = null
        this.words.clear()
        this.sheet.setHidden(false)
        this.friends.setHidden(false)
        this.clouds.setHidden(false)
        this.stage.setScene('day')
        this.sound.setTune('day')
        this.pet.autonomous = true
        this.setState('alive')
    }

    /**
     * Egg
     */
    layEgg()
    {
        this.sheet.setLocked(true)
        this.setState('egg')
        this.egg = new Egg()
        this.hand.owners.unshift(this.egg)
        this.egg.on('grab', () =>
        {
            this.sound.play('print', { volume: 2 })
        })
        this.egg.on('peel', (progress) =>
        {
            this.sound.peel(progress)
        })
        this.egg.on('settle', () =>
        {
            this.sound.play('print')
        })
        this.egg.on('crack', () =>
        {
            this.sound.peel(Math.random())
            this.sound.play('peel', { volume: 0.7 })
        })
        this.egg.on('open', () =>
        {
            this.hatch()
        })
        this.egg.on('done', () =>
        {
            this.removeEgg()
        })
    }

    removeEgg()
    {
        const index = this.hand.owners.indexOf(this.egg)
        if(index !== - 1)
        {
            this.hand.owners.splice(index, 1)
        }
        this.egg.destroy()
        this.egg = null
    }

    hatch()
    {
        this.sound.play('peel')
        this.sound.play('levelUp')
        this.sound.speak('ah')
        this.pet.show(this.petState.getStage().scale)
        this.pet.cheer(1.6)
        this.pet.autonomous = true
        this.shout('peel', { velocityY: 7 })
        this.particles.emit('star', 0, this.stage.groundAt(0) + 1.5, 16)
        this.camera.shake(0.12)
        this.sheet.deal()
        this.sound.setTune('day')
        this.setState('alive')
        this.trigger('statsChange', [this.petState.rounded])
        this.delay(1.2, () =>
        {
            this.say('Hello, robot! Peel a snack off the sheet and slap it on.')
        })
        this.save()
    }

    /**
     * State, messages and save
     */
    setState(state)
    {
        this.state = state
        this.trigger('stateChange', [state])
    }

    say(text)
    {
        this.trigger('message', [text])
    }

    toggleMute()
    {
        const muted = !this.sound.muted
        this.sound.setMuted(muted)
        this.trigger('muteChange', [muted])
        this.save()
    }

    load()
    {
        this.storage.on('save.game', () =>
        {
            this.save()
        })

        const save = this.storage.load()
        this.sound.setMuted(Boolean(save?.muted))
        this.trigger('muteChange', [this.sound.muted])
        this.bestScore = save?.best ?? 0
        const known = (food) => food === 'none' || FOODS.includes(food)
        if(save?.look && known(save.look.body) && known(save.look.top))
        {
            this.look = { ...save.look }
        }
        for(const key of save?.found ?? [])
        {
            this.found.add(key)
        }
        this.trigger('albumChange', [this.found])
        this.inviteFriends()
        this.pet.setLook(this.look.body, this.look.top)

        if(!save?.hatched)
        {
            this.layEgg()
            return
        }

        this.petState.load(save.pet)
        const away = (Date.now() - (save.lastSeen ?? Date.now())) * 0.001
        this.petState.applyOffline(away)
        this.restore(away)
    }

    // Pick up where it left off
    restore(away)
    {
        const stage = this.petState.getStage()
        this.sound.voice = this.config.sound.voice[stage.name]
        this.pet.show(stage.scale)
        this.trigger('statsChange', [this.petState.rounded])
        this.sheet.deal()

        if(!this.petState.alive)
        {
            this.comeUnstuck()
            return
        }

        // Everyone naps while you are out, and wakes when you come back
        this.petState.setSleeping(false)
        this.pet.autonomous = true
        this.pet.cheer(1.2)
        this.sound.setTune('day')
        this.setState('alive')
        this.say(away > 3600 ? 'You came back!' : 'Hello again!')
    }

    save()
    {
        this.storage.save({
            pet: this.petState.serialize(),
            look: this.look,
            found: [...this.found],
            best: this.bestScore,
            muted: this.sound.muted,
            hatched: this.state !== 'egg',
            lastSeen: Date.now()
        })
    }

    // Start over with a new egg, only from the debug panel
    reset()
    {
        this.storage.off('save.game') // Leaving the page must not write the old pet back
        this.saveTimer = Infinity
        this.storage.clear()
        window.location.reload()
    }

    /**
     * Debug
     */
    setDebug()
    {
        if(!this.debug.active)
        {
            return
        }

        this.debugFolder = this.debug.ui.addFolder('Game')
        for(const name of this.config.stats.names)
        {
            this.debugFolder
                .add(this.petState.stats, name)
                .min(0)
                .max(100)
                .onChange((value) => this.petState.setStat(name, value))
        }
        this.debugFolder.add(this, 'timeScale').min(1).max(50).step(1)
        const actions = {
            hatch: () => this.egg?.poke(),
            evolve: () => this.petState.evolve(),
            unstick: () => this.petState.die(),
            mess: () => this.mess.drop(this.pet.x),
            storm: () => this.startStorm(),
            reset: () => this.reset(),
            fillAlbum: () =>
            {
                FOODS.forEach((body) => FOODS.forEach((top) => this.found.add(`${body}-${top}`)))
                this.trigger('albumChange', [this.found])
            }
        }
        for(const name in actions)
        {
            this.debugFolder.add(actions, name)
        }
    }

    /**
     * Frame
     */
    layout()
    {
        this.egg?.layout()
    }

    update(delta)
    {
        this.hand.update(delta)
        this.egg?.update(delta)
        this.updateWatch()
        this.storm?.update(delta)
        this.updateTarget()

        this.landWord = Math.max(0, this.landWord - delta)
        this.pokeTimer = Math.max(0, this.pokeTimer - delta)
        if(this.pokeTimer === 0)
        {
            this.pokes = 0
        }

        if(this.state === 'alive')
        {
            this.updateAlive(delta)
        }

        this.saveTimer -= delta
        if(this.saveTimer <= 0)
        {
            this.saveTimer = this.config.storage.interval
            this.save()
        }
    }

    updateAlive(delta)
    {
        const { petState, pet, props } = this
        petState.update(delta * this.timeScale, this.mess.count())
        if(this.state !== 'alive')
        {
            return
        }

        this.mess.digest(delta, pet.x)
        this.updateMeal(delta)
        this.updateWash(delta)
        pet.sad = petState.getMood().sad > 0.35

        if(petState.sleeping)
        {
            this.updateSleep(delta)
        }
        else
        {
            this.chaseSnack()
            this.updateCraving(delta)
            this.updateGrowl(delta)
        }
        props.followHead(pet.x, pet.headY, !petState.sleeping && pet.activity !== 'held', delta)
    }

    // An empty tummy has a lot to say
    updateGrowl(delta)
    {
        if(this.petState.stats.tummy >= this.config.stats.low)
        {
            return
        }
        this.growlTimer -= delta
        if(this.growlTimer <= 0)
        {
            this.growlTimer = this.config.pet.growlTime
            this.shout('grr', { velocityY: 4, scale: 1.1 })
            this.sound.speak('grr', { volume: this.config.sound.growlVolume })
            this.pet.squish(0.5)
        }
    }

    // Eyes follow the finger, unless there is something better to look at
    updateWatch()
    {
        const { hand, pet, pointer } = this
        if(hand.isHolding(this.sheet))
        {
            return
        }
        if(hand.isHolding(pet) || (pointer.isInside && pointer.getIdleTime() < this.config.pointer.idleLook))
        {
            pet.watch.set(this.stage.toX(pointer.screen.x), this.stage.toY(pointer.screen.y))
            return
        }
        pet.watch.set(pet.x, pet.middleY)
    }

    // Balls and words bounce off the pet. In a storm the cloud is the target
    updateTarget()
    {
        if(this.storm)
        {
            return
        }
        const { target, pet } = this
        target.x = pet.x
        target.y = pet.middleY
        target.radius = this.state === 'alive' && !this.petState.sleeping && pet.activity !== 'held' ? pet.radius : 0
        this.words.target = target
    }

    destroy()
    {
        if(this.state !== 'egg' || this.found.size)
        {
            this.save()
        }
        this.world.off('ready.game')
        this.ui.off('action.game')
        this.storage.off('save.game')
        for(const call of this.calls)
        {
            call.kill()
        }
        this.calls.clear()
        this.hand.destroy()
        this.storm?.destroy()
        this.egg?.destroy()
        this.meal?.sticker.destroy()
        for(const name of ['ballGone', 'grab', 'throw', 'tap', 'bump', 'hit'])
        {
            this.words.off(`${name}.game`)
        }
    }
}
