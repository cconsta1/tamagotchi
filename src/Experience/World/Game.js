import * as THREE from 'three'
import gsap from 'gsap'
import Experience from '../Experience.js'
import EventEmitter from '../Utils/EventEmitter.js'
import PetState from './Pet/PetState.js'

const LOW_MESSAGES = {
    fuel: 'My fuel cell is running low…',
    joy: 'I\'m feeling a bit bored…',
    shine: 'I could really use a polish…',
    charge: 'So… sleepy… need a charge…'
}
const PET_LINES = ['Hehe!', 'Beep boop ♥', 'More pats!', 'That tickles!', 'Whirr…', '♥']
const EAT_LINES = ['Yum, fresh fuel!', 'Crunchy volts!', 'Mmm, tasty amps!']

// Top-level state machine: egg -> hatching -> alive -> dead
// Coordinates the pet, items and effects, and answers the UI's actions
export default class Game extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.time = this.experience.time
        this.debug = this.experience.debug
        this.config = this.experience.config
        this.storage = this.experience.storage
        this.sound = this.experience.sound
        this.pointer = this.experience.pointer
        this.camera = this.experience.camera
        this.ui = this.experience.ui
        this.world = this.experience.world
        this.environment = this.world.environment
        this.island = this.world.island
        this.giftBox = this.world.giftBox
        this.pet = this.world.pet
        this.mess = this.world.mess
        this.food = this.world.food
        this.particles = this.world.particles

        // Setup
        this.state = 'egg'
        this.sleep = 'awake' // awake, bedtime, asleep
        this.lastMessage = 'Tap deploy to wake your bot.'
        this.timeScale = 1
        this.saveTimer = this.config.storage.interval
        this.zzzTimer = 0
        this.pokes = []
        this.hovered = null
        this.dragging = false
        this.targets = []
        this.lookPoint = new THREE.Vector3()
        this.dropPoint = new THREE.Vector3()
        this.anchorPoint = new THREE.Vector3()
        this.petState = new PetState(this.config)

        this.setUIEvents()
        this.setGiftBoxEvents()
        this.setPetEvents()
        this.setFoodEvents()
        this.setPetStateEvents()
        this.setPointer()
        this.setStorage()
        this.setDebug()
    }

    // Buttons and keys arrive as 'action' events from the UI
    setUIEvents()
    {
        this.ui.on('action.game', (name) =>
        {
            this.handleAction(name)
        })
    }

    setGiftBoxEvents()
    {
        this.giftBox.on('hatchStart.game', () =>
        {
            this.setState('hatching')
            this.say('Egg wobbling… almost ready!')
        })

        this.giftBox.on('hatched.game', () =>
        {
            this.hatch()
        })
    }

    setPetEvents()
    {
        this.pet.on('arrive.game', (purpose) =>
        {
            if(purpose === 'food')
            {
                this.tryEat()
            }
            else if(purpose === 'bed' && this.sleep === 'bedtime')
            {
                this.pet.turnTowards(this.camera.instance.position, 1)
                this.pet.sit()
            }
        })

        this.pet.on('asleep.game', () =>
        {
            if(this.sleep === 'bedtime')
            {
                this.sleep = 'asleep'
                this.petState.setSleeping(true)
            }
        })
    }

    setFoodEvents()
    {
        this.food.on('landed.game', () =>
        {
            if(this.canWalk())
            {
                this.pet.goTo(this.food.group.position, 'food')
            }
        })
    }

    setPetStateEvents()
    {
        this.petState.on('change', () =>
        {
            this.trigger('statsChange', [this.petState.stats])
        })

        this.petState.on('low', (name) =>
        {
            this.say(LOW_MESSAGES[name])
        })

        this.petState.on('neglectWarning', () =>
        {
            this.say('Help! My systems are shutting down…')
        })

        this.petState.on('evolve', (name) =>
        {
            this.evolve(name)
        })

        this.petState.on('death', () =>
        {
            this.die()
        })
    }

    // Pointer: hover, click the pet or a mess, drag the snack
    setPointer()
    {
        this.pointer.on('down.game', () =>
        {
            const hit = this.pick()
            if(hit && hit.kind === 'food' && this.state === 'alive')
            {
                this.startDrag()
            }
        })

        this.pointer.on('move.game', () =>
        {
            if(this.dragging)
            {
                this.updateDrag()
            }
            else
            {
                this.updateHover()
            }
        })

        this.pointer.on('up.game', () =>
        {
            if(this.dragging)
            {
                this.endDrag()
            }
        })

        this.pointer.on('click.game', () =>
        {
            const hit = this.pick()
            if(!hit)
            {
                return
            }

            if(hit.kind === 'pet')
            {
                this.petPet(hit.part)
            }
            else if(hit.kind === 'mess')
            {
                this.wipeMess(hit.item)
            }
        })
    }

    // Restore a saved pet, or wait for a fresh egg
    setStorage()
    {
        this.storage.on('save.game', () =>
        {
            this.save()
        })

        const save = this.storage.load()
        if(!save)
        {
            return
        }

        this.sound.setMuted(Boolean(save.muted))

        if(!save.hatched)
        {
            return
        }

        // Skip the box, bring the pet straight back (awake)
        this.petState.load(save)
        this.petState.setSleeping(false)
        this.giftBox.skip()
        this.pet.spawn()
        this.pet.setStageScale(this.petState.getStage().scale)

        if(!this.petState.alive)
        {
            this.pet.die()
            this.setState('dead')
            this.say('Your buddy is still powered down. Reboot to start over')
            return
        }

        // Time away
        const away = (Date.now() - (save.lastSeen ?? Date.now())) * 0.001
        this.petState.applyOffline(away)
        this.setState('alive')
        this.say(away > 60 ? `Welcome back! You were gone ${this.formatDuration(away)}.` : 'Welcome back!')
    }

    setDebug()
    {
        if(!this.debug.active)
        {
            return
        }

        this.debugFolder = this.debug.ui.addFolder('Game')

        // Stats
        for(const name of this.config.stats.names)
        {
            this.debugFolder
                .add(this.petState.stats, name)
                .min(0)
                .max(this.config.stats.max)
                .step(1)
                .listen()
                .onChange((value) =>
                {
                    this.petState.setStat(name, value)
                })
        }
        this.debugFolder.add(this.petState, 'care').min(0).max(100).step(0.1).listen().disable()
        this.debugFolder.add(this.petState, 'age').min(0).max(2000).step(1).listen().disable()
        this.debugFolder.add(this, 'timeScale').min(1).max(50).step(1)

        // Events
        const actions = {
            hatch: () =>
            {
                if(this.giftBox.hatch())
                {
                    this.giftBox.timer = 0
                }
            },
            evolve: () => this.petState.evolve(),
            spawnMess: () => this.mess.spawn(this.pet.model.position),
            kill: () => this.petState.die(),
            resetSave: () =>
            {
                this.storage.clear()
                this.reboot()
            }
        }
        for(const name in actions)
        {
            this.debugFolder.add(actions, name)
        }
    }

    /**
     * Actions coming from the UI
     */
    handleAction(name)
    {
        if(name === 'deploy')
        {
            this.giftBox.hatch()
            return
        }

        if(name === 'reboot')
        {
            if(this.state === 'dead')
            {
                this.reboot()
            }
            return
        }

        if(this.state !== 'alive')
        {
            return
        }

        // Asleep: only Sleep (to wake up) works
        if(this.sleep !== 'awake' && name !== 'sleep')
        {
            this.say('Shh… I\'m recharging. Tap Sleep to wake me.')
            return
        }

        if(name === 'feed')
        {
            this.feed()
        }
        else if(name === 'play')
        {
            this.play()
        }
        else if(name === 'clean')
        {
            this.clean()
        }
        else if(name === 'sleep')
        {
            this.toggleSleep()
        }
    }

    canWalk()
    {
        return this.state === 'alive' && this.sleep === 'awake' && !this.dragging
    }

    // Drop a snack in front of the pet, or go get the one already there
    feed()
    {
        if(this.food.isAvailable())
        {
            if(this.food.state === 'ground')
            {
                this.pet.goTo(this.food.group.position, 'food')
            }
            this.say('Ooh, a snack!')
            return
        }

        const position = this.pet.model.position
        const angle = this.pet.model.rotation.y
        this.dropPoint.set(position.x + Math.sin(angle) * 2.4, 0, position.z + Math.cos(angle) * 2.4)
        this.pet.clampToIsland(this.dropPoint)
        this.food.drop(this.dropPoint)
        this.say('Snack incoming!')
    }

    // Eat if the snack is close enough, otherwise keep walking to it
    tryEat()
    {
        if(!this.food.isAvailable() || this.food.state === 'dragging')
        {
            return
        }

        if(this.isFoodInReach())
        {
            this.eat()
        }
        else
        {
            this.pet.goTo(this.food.group.position, 'food')
        }
    }

    isFoodInReach()
    {
        const distance = Math.hypot(
            this.food.group.position.x - this.pet.model.position.x,
            this.food.group.position.z - this.pet.model.position.z
        )
        return distance < this.config.food.eatDistance * this.pet.baseScale * 1.6
    }

    eat()
    {
        const position = this.food.group.position
        this.particles.emit('sparkles', position, 18)
        this.particles.emit('bolts', position, 6)
        this.food.consume()

        this.petState.apply(this.config.actions.feed)
        this.petState.startle(0.5)
        this.pet.playEmote('Jump', this.camera.instance.position)
        this.sound.play('popSound', { rate: 1.3 })
        this.say(EAT_LINES[Math.floor(Math.random() * EAT_LINES.length)])
    }

    // Placeholder until the mini-game: a happy dance
    play()
    {
        this.petState.apply(this.config.actions.play)
        this.pet.playEmote('Dance', this.camera.instance.position)
        this.emitAtHead('hearts', 6)
        this.say('Playtime! Watch my moves!')
    }

    // Wipe every mess with a little sweep of sparkles
    clean()
    {
        const wiped = this.mess.wipeAll()
        for(const { position, delay } of wiped)
        {
            const point = position.clone()
            gsap.delayedCall(delay + 0.1, () =>
            {
                this.particles.emit('sparkles', point, 10)
            })
        }

        this.petState.apply(this.config.actions.clean)
        this.pet.playEmote('ThumbsUp', this.camera.instance.position)
        this.emitAtHead('sparkles', 12)
        this.sound.play('popSound', { rate: 1.6 })
        this.say(wiped.length ? 'All tidy and shiny!' : 'Polished to a shine!')
    }

    wipeMess(item)
    {
        if(this.state !== 'alive' || !this.mess.wipe(item))
        {
            return
        }

        this.particles.emit('sparkles', item.group.position, 12)
        this.petState.apply({ shine: this.config.mess.wipeShine })
        this.sound.play('popSound', { rate: 1.8, volume: 0.6 })
        if(this.mess.items.length <= 1)
        {
            this.say('Sparkly clean, thanks!')
        }
    }

    // Lights off, walk to the charger, sit and sleep; or wake up
    toggleSleep()
    {
        if(this.sleep === 'awake')
        {
            this.sleep = 'bedtime'
            this.food.clear()
            this.environment.setNight(true, this.config.sleep.lightsDuration)
            this.pet.goTo(this.island.chargingPad.position, 'bed')
            this.trigger('sleepChange', [true])
            this.say('Lights out… heading to my charger.')
        }
        else
        {
            this.wakeUp(true)
        }
    }

    wakeUp(early)
    {
        const config = this.config.sleep

        if(early && this.petState.stats.charge < config.wakeEarlyBelow)
        {
            this.petState.apply({ joy: config.wakeEarlyJoy })
            this.petState.annoy(0.5)
            this.say('Five more minutes… *yawn*')
        }
        else
        {
            this.say(early ? 'Good morning!' : 'Fully charged! Good morning!')
        }

        this.sleep = 'awake'
        this.petState.setSleeping(false)
        this.environment.setNight(false, config.lightsDuration)
        if(this.pet.brain.activity === 'walk')
        {
            this.pet.setIdle()
        }
        else
        {
            this.pet.wake()
        }
        this.trigger('sleepChange', [false])
    }

    /**
     * Pointer interactions
     */
    // What is under the pointer: pet, food or a mess
    pick()
    {
        const targets = this.targets
        targets.length = 0

        if(this.state === 'alive')
        {
            targets.push(...this.pet.hitboxList)
            if(this.food.isAvailable())
            {
                targets.push(...this.food.hitboxList)
            }
            targets.push(...this.mess.getHitboxes())
        }

        const hit = this.pointer.raycast(targets)
        if(!hit)
        {
            return null
        }

        const object = hit.object
        if(object.userData.part)
        {
            return { kind: 'pet', part: object.userData.part }
        }
        if(object === this.food.hitbox)
        {
            return { kind: 'food' }
        }
        if(object.userData.mess)
        {
            return { kind: 'mess', item: object.userData.mess }
        }
        return null
    }

    updateHover()
    {
        const hit = this.pick()
        const previous = this.hovered
        const same = previous && hit && previous.kind === hit.kind && previous.item === hit.item

        if(same || (!previous && !hit))
        {
            return
        }

        this.setHovered(previous, false)
        this.setHovered(hit, true)
        this.hovered = hit
        this.trigger('cursor', [hit ? (hit.kind === 'food' ? 'grab' : 'pointer') : ''])
    }

    setHovered(hit, hovered)
    {
        if(!hit)
        {
            return
        }

        if(hit.kind === 'pet')
        {
            this.pet.setHovered(hovered)
        }
        else if(hit.kind === 'food')
        {
            this.food.setHovered(hovered)
        }
        else if(hit.kind === 'mess')
        {
            this.mess.setHovered(hit.item, hovered)
        }
    }

    // Grab the snack: the camera stops orbiting while we drag
    startDrag()
    {
        this.dragging = true
        this.camera.controls.enabled = false
        this.food.startDrag()
        this.trigger('cursor', ['grabbing'])

        if(this.pet.brain.purpose === 'food')
        {
            this.pet.setIdle()
        }
    }

    updateDrag()
    {
        if(this.pointer.getGroundPoint(this.dropPoint, this.config.food.hoverHeight))
        {
            this.pet.clampToIsland(this.dropPoint)
            this.food.dragTo(this.dropPoint)
        }
    }

    // Let go on the pet to feed it at once, anywhere else to drop it there
    endDrag()
    {
        this.dragging = false
        this.camera.controls.enabled = true
        this.trigger('cursor', ['grab'])

        if(this.sleep === 'awake' && this.isFoodInReach())
        {
            this.eat()
        }
        else
        {
            this.food.release()
        }
    }

    // Petting: joy and hearts, but poking too fast annoys it
    petPet(part)
    {
        this.pet.boop()

        if(this.sleep !== 'awake')
        {
            this.say('Zzz… mmh…')
            return
        }

        // Pokes inside the window
        const now = this.time.elapsed * 0.001
        const config = this.config.petting
        while(this.pokes.length && now - this.pokes[0] > config.window)
        {
            this.pokes.shift()
        }
        this.pokes.push(now)

        if(this.pokes.length >= config.annoyAfter)
        {
            this.pokes.length = 0
            this.petState.annoy(1)
            this.petState.apply({ joy: config.annoyJoy })
            this.pet.playEmote('No', this.camera.instance.position)
            this.sound.play('popSound', { rate: 0.6 })
            this.say('Hey! That\'s too much poking!')
            return
        }

        this.petState.apply({ joy: config.joy })
        this.petState.startle(0.25)
        this.pet.playEmote(part === 'head' ? 'Wave' : 'Yes', this.camera.instance.position)
        this.emitAtHead('hearts', 5)
        this.sound.play('popSound', { rate: 1.2 + this.petState.stats.joy * 0.008, volume: 0.7 })
        this.say(PET_LINES[Math.floor(Math.random() * PET_LINES.length)])
    }

    emitAtHead(preset, count)
    {
        this.pet.headAnchor.getWorldPosition(this.anchorPoint)
        this.particles.emit(preset, this.anchorPoint, count)
    }

    // Look at the dragged snack, the pointer on the ground, or the camera when the pointer rests
    updateLook()
    {
        const pointerActive = this.pointer.isOnScreen() && this.pointer.getIdleTime() < this.config.pointer.idleLook

        if(this.dragging)
        {
            this.lookPoint.copy(this.food.group.position)
        }
        else if(!pointerActive || !this.pointer.getGroundPoint(this.lookPoint, 0))
        {
            this.lookPoint.copy(this.camera.instance.position)
        }

        this.pet.setLookTarget(this.lookPoint)
    }

    /**
     * Life cycle
     */
    hatch()
    {
        this.petState.reset()
        this.mess.clearAll()
        this.mess.resetTimer()

        // Pop out from nothing to baby size
        this.pet.setStageScale(0.01)
        this.pet.spawn()
        this.pet.setStageScale(this.petState.getStage().scale, true)
        this.petState.startle(1)

        this.setState('alive')
        this.trigger('stageChange', [this.petState.getStage().name])
        this.say('Hi! I\'m awake and ready to play.')
        this.save()
    }

    evolve(name)
    {
        const stage = this.petState.getStage()

        this.pet.setStageScale(stage.scale, true)
        if(this.sleep === 'awake')
        {
            this.pet.playEmote('Jump', this.camera.instance.position)
        }
        this.petState.startle(1)
        this.emitAtHead('confetti', 70)
        this.emitAtHead('sparkles', 24)
        this.sound.play('popSound', { rate: 1.4 })

        this.trigger('stageChange', [name])
        this.say(`I grew up! I'm a ${name} now.`)
        this.save()
    }

    die()
    {
        if(this.sleep !== 'awake')
        {
            this.sleep = 'awake'
            this.environment.setNight(false, 1)
            this.trigger('sleepChange', [false])
        }
        this.food.clear()
        this.pet.die()
        this.setState('dead')
        this.say('Oh no! Your buddy powered down. Reboot to start over')
        this.save()
    }

    // Back to a fresh gift box
    reboot()
    {
        this.mess.clearAll()
        this.food.clear()
        this.petState.reset()
        this.pet.hide()
        this.giftBox.reset()
        this.setState('egg')
        this.trigger('stageChange', [this.petState.getStage().name])
        this.say('Fresh egg delivered. Tap deploy to wake your bot.')
        this.save()
    }

    setState(state)
    {
        this.state = state
        this.trigger('stateChange', [state])
    }

    /**
     * Messages and save
     */
    // Speech bubble and log
    say(text)
    {
        this.lastMessage = text
        this.trigger('message', [text])
    }

    formatDuration(seconds)
    {
        const hours = Math.floor(seconds / 3600)
        const minutes = Math.round((seconds % 3600) / 60)
        return hours > 0 ? `${hours}h ${minutes}m` : `${minutes} min`
    }

    save()
    {
        const hatched = this.state === 'alive' || this.state === 'dead'

        this.storage.save({
            ...(hatched ? this.petState.serialize() : {}),
            hatched,
            lastSeen: Date.now(),
            muted: this.sound.muted
        })
    }

    update(delta)
    {
        // Paused while the tab is hidden
        if(this.time.hidden)
        {
            return
        }

        // Autosave on real time
        this.saveTimer -= delta
        if(this.saveTimer <= 0)
        {
            this.saveTimer = this.config.storage.interval
            this.save()
        }

        // Simulation runs on scaled time
        if(this.state === 'alive')
        {
            const simDelta = delta * this.timeScale
            this.petState.update(simDelta, this.mess.items.length)
            this.mess.update(simDelta, this.pet.model.position)
            this.updateSleep(delta)
        }

        this.pet.autonomous = this.canWalk()
        this.updateLook()
        this.pet.setMood(this.petState.getMood())
    }

    // Zzz while asleep, wake up once full
    updateSleep(delta)
    {
        if(this.sleep !== 'asleep')
        {
            return
        }

        this.zzzTimer -= delta
        if(this.zzzTimer <= 0)
        {
            this.zzzTimer = this.config.sleep.zzzInterval
            this.emitAtHead('zzz', 1)
        }

        if(this.petState.stats.charge >= this.config.stats.max)
        {
            this.wakeUp(false)
        }
    }

    destroy()
    {
        this.ui.off('action.game')
        this.storage.off('save.game')
        this.pointer.off('down.game')
        this.pointer.off('move.game')
        this.pointer.off('up.game')
        this.pointer.off('click.game')
        this.mess.destroy()
    }
}
