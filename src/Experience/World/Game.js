import * as THREE from 'three'
import gsap from 'gsap'
import Experience from '../Experience.js'
import EventEmitter from '../Utils/EventEmitter.js'
import PetState from './Pet/PetState.js'
import BoltCatch from './MiniGame/BoltCatch.js'

const LOW_MESSAGES = {
    fuel: 'My fuel cell is running low…',
    joy: 'I\'m feeling a bit bored…',
    shine: 'I could really use a polish…',
    charge: 'So… sleepy… need a charge…'
}
const KEY_SOUNDS = { a: 'cursor', b: 'confirm', c: 'back' }
const PET_LINES = ['Hehe!', 'Beep boop ♥', 'More pats!', 'That tickles!', 'Whirr…', '♥']
const EAT_LINES = ['Yum, fresh fuel!', 'Crunchy volts!', 'Mmm, tasty amps!']
const CHARGE_LINES = ['Something is moving in there…', 'It\'s getting warmer!', 'Here it comes!']

// Top-level state machine: egg -> hatching -> alive (<-> minigame) -> dead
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
        this.egg = this.world.egg
        this.pet = this.world.pet
        this.mess = this.world.mess
        this.food = this.world.food
        this.particles = this.world.particles

        // Setup
        this.state = 'egg'
        this.sleep = 'awake' // awake, bedtime, asleep
        this.lastMessage = 'Tap the egg to hatch your bot!'
        this.timeScale = 1
        this.saveTimer = this.config.storage.interval
        this.alertCooldown = 0 // Seconds until the low stat alert may beep again
        this.zzzTimer = 0
        this.pokes = []
        this.hovered = null
        this.dragging = false
        this.targets = []
        this.lookPoint = new THREE.Vector3()
        this.dropPoint = new THREE.Vector3()
        this.anchorPoint = new THREE.Vector3()
        this.hatchCall = null
        this.boltCatch = null
        this.bestScore = 0
        this.petState = new PetState(this.config)

        this.setUIEvents()
        this.setEggEvents()
        this.setPetEvents()
        this.setFoodEvents()
        this.setMessEvents()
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

        this.ui.on('steer.game', (axis) =>
        {
            this.boltCatch?.setSteer(axis)
        })

        // The A, B and C keys each have their own blip
        this.ui.on('press.game', (key) =>
        {
            this.sound.play(KEY_SOUNDS[key])
        })
    }

    // Tap, tap, tap: the egg shakes harder, cracks, pops, and the robot comes out
    setEggEvents()
    {
        this.egg.on('charge.game', (charge, taps) =>
        {
            if(this.state === 'egg')
            {
                this.setState('hatching')
            }

            const strength = charge / taps
            this.sound.play('shake', { pitch: 1 + strength * 0.5 })
            this.sound.play('chirp', { pitch: 0.8 + strength * 0.4, volume: 0.6 })
            this.camera.shake(0.04 + strength * 0.08)
            this.say(CHARGE_LINES[Math.min(charge, CHARGE_LINES.length) - 1])
        })

        this.egg.on('open.game', () =>
        {
            this.clearHover()
            this.sound.play('hatch')
            this.camera.dollyIn(0.18, 1.8) // Gentler than before: the egg is robot-sized now, keep its top in frame on portrait

            // A beat for the top half to clear, then pop out with an overshoot (a plain fade-in for reduced motion)
            this.hatchCall = gsap.delayedCall(this.config.hatch.revealDelay, () =>
            {
                this.hatchCall = null
                this.petState.reset()
                this.pet.setStageScale(0.01)
                this.pet.spawn()
                this.pet.setStageScale(this.petState.getStage().scale, true, this.egg.reducedMotion ? 'sine.out' : 'back.out(3)')
                this.pet.playEmote('Wave', this.camera.instance.position)
                this.petState.startle(1)
                this.particles.emit('hearts', this.egg.topPoint, 8)
            })
        })

        this.egg.on('hatched.game', () =>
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
            this.sound.play('pop', { pitch: 0.8, volume: 0.6 })
            if(this.canWalk())
            {
                this.pet.goTo(this.food.group.position, 'food')
            }
        })
    }

    // Spent cells land with a plip; the HUD hears how many are lying around
    setMessEvents()
    {
        this.mess.on('drop.game', () =>
        {
            this.sound.play('plip', { pitch: 0.9 + Math.random() * 0.2 })
        })

        this.mess.on('change.game', (count) =>
        {
            this.trigger('messChange', [count])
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
            this.playLowAlert()
        })

        this.petState.on('neglectWarning', () =>
        {
            this.sound.play('sad', { pitch: 1.3, volume: 0.6 })
            this.camera.shake(0.2)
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

            if(hit.kind === 'egg')
            {
                this.egg.tap()
            }
            else if(hit.kind === 'pet')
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
        this.trigger('muteChange', [this.sound.muted])
        this.bestScore = save.best ?? 0

        if(!save.hatched)
        {
            return
        }

        // Skip the egg, bring the pet straight back (awake)
        this.petState.load(save)
        this.petState.setSleeping(false)
        this.egg.skip()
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
            hatch: () => this.egg.autoOpen(),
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

        // Bolt Catch tuning, read when the next round starts
        const mini = this.config.miniGame
        const miniFolder = this.debugFolder.addFolder('Bolt Catch')
        miniFolder.add(mini, 'duration').min(5).max(60).step(1)
        miniFolder.add(mini, 'minCharge').min(0).max(100).step(1)
        miniFolder.add(mini, 'moveSpeed').min(2).max(25).step(0.5)
        miniFolder.add(mini, 'catchRadius').min(0.3).max(2).step(0.05)
        miniFolder.add(mini.fallSpeed, '0').min(1).max(15).step(0.1).name('fallSpeedStart')
        miniFolder.add(mini.fallSpeed, '1').min(1).max(15).step(0.1).name('fallSpeedEnd')
        miniFolder.add(mini.spawnInterval, '0').min(0.1).max(2).step(0.01).name('spawnStart')
        miniFolder.add(mini.spawnInterval, '1').min(0.1).max(2).step(0.01).name('spawnEnd')
        miniFolder.add(mini.gearChance, '0').min(0).max(1).step(0.01).name('gearChanceStart')
        miniFolder.add(mini.gearChance, '1').min(0).max(1).step(0.01).name('gearChanceEnd')
        miniFolder.add(mini, 'gearPenalty').min(0).max(100).step(1)
        miniFolder.add(this, 'bestScore').listen().disable()
        miniFolder.add({ startRound: () => this.handleAction('play') }, 'startRound')
        miniFolder.add({
            endRound: () =>
            {
                if(this.boltCatch?.phase === 'play')
                {
                    this.boltCatch.clock = mini.duration
                }
            }
        }, 'endRound')
        miniFolder.add({
            resetBest: () =>
            {
                this.bestScore = 0
                this.save()
            }
        }, 'resetBest')
    }

    /**
     * Actions coming from the UI
     */
    handleAction(name)
    {
        if(name === 'deploy')
        {
            this.egg.autoOpen()
            return
        }

        if(name === 'mute')
        {
            this.sound.setMuted(!this.sound.muted)
            this.trigger('muteChange', [this.sound.muted])
            this.sound.play('confirm')
            this.save()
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

        if(this.state === 'minigame')
        {
            this.handleMiniGameAction(name)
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
            this.startMiniGame()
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
        this.sound.play('pop', { pitch: 1.2 })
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
        this.mess.queueDigest()

        this.petState.apply(this.config.actions.feed)
        this.petState.startle(0.5)
        this.pet.playEmote('Jump', this.camera.instance.position)
        this.sound.play('eat')
        this.say(EAT_LINES[Math.floor(Math.random() * EAT_LINES.length)])
    }

    /**
     * Bolt Catch
     */
    // Front view, the robot runs the lane, a round starts
    startMiniGame()
    {
        if(this.petState.stats.charge < this.config.miniGame.minCharge)
        {
            this.sound.play('sad', { pitch: 1.4, volume: 0.5 })
            this.say('Too sleepy for games… charge me up first!')
            return
        }

        const view = this.config.miniGame.camera
        this.food.clear()
        this.clearHover()
        this.pokes.length = 0
        this.setState('minigame')
        this.camera.moveTo(new THREE.Vector3().fromArray(view.position), new THREE.Vector3().fromArray(view.target), 1.2)
        this.sound.play('whoosh', { pitch: 1.2 })
        this.say('Catch the bolts, dodge the rusty gears!')
        this.createBoltCatch()
    }

    createBoltCatch()
    {
        this.boltCatch = new BoltCatch()

        this.boltCatch.on('countdown', (count) =>
        {
            this.sound.play(count === 0 ? 'chirp' : 'pop', { pitch: count === 0 ? 1.2 : 0.9 + (3 - count) * 0.12 })
            this.trigger('miniGameCountdown', [count])
        })

        this.boltCatch.on('hud', (hud) =>
        {
            this.trigger('miniGameHud', [hud])
        })

        this.boltCatch.on('catch', (combo, multiplier) =>
        {
            this.sound.play('coin', { pitch: 1 + Math.min(combo, 12) * 0.045, volume: 0.8 })
            this.petState.startle(0.2)
            if(multiplier > 1 && combo % this.config.miniGame.comboStep === 0)
            {
                this.say(`Combo x${multiplier}!`)
            }
        })

        this.boltCatch.on('hit', () =>
        {
            this.sound.play('annoyed')
            this.camera.shake(0.18)
            this.petState.annoy(0.6)
        })

        this.boltCatch.on('miss', () =>
        {
            this.sound.play('pop', { pitch: 0.55, volume: 0.4 })
        })

        this.boltCatch.on('end', (result) =>
        {
            this.finishMiniGame(result)
        })

        this.trigger('miniGameStart')
    }

    // Rewards, best score, a little celebration behind the end card
    finishMiniGame(result)
    {
        const config = this.config.miniGame
        const isBest = result.score > this.bestScore
        const joy = Math.min(config.joyMax, config.joyBase + result.score * config.joyPerPoint)

        this.bestScore = Math.max(this.bestScore, result.score)
        this.petState.apply({ joy, ...config.cost })
        this.pet.playEmote(result.score >= 150 ? 'Dance' : 'ThumbsUp', this.camera.instance.position)
        this.emitAtHead(isBest ? 'confetti' : 'sparkles', isBest ? 60 : 16)
        this.sound.play(isBest ? 'levelUp' : 'coin')
        this.say(isBest && result.score > 0 ? 'New record!' : 'That was fun!')
        this.save()

        this.trigger('miniGameEnd', [{ ...result, best: this.bestScore, isBest, joy: Math.round(joy) }])
    }

    handleMiniGameAction(name)
    {
        if(name === 'playAgain' && this.boltCatch?.phase === 'done')
        {
            this.destroyBoltCatch()
            if(this.petState.stats.charge < this.config.miniGame.minCharge)
            {
                this.exitMiniGame()
                this.say('I\'m out of juice… time for a recharge!')
                return
            }
            this.createBoltCatch()
        }
        else if(name === 'playDone' || name === 'quit')
        {
            this.exitMiniGame()
        }
    }

    // Back to the island view
    exitMiniGame()
    {
        this.destroyBoltCatch()
        this.camera.release()
        this.pet.setIdle()
        if(this.state === 'minigame')
        {
            this.setState('alive')
        }
    }

    destroyBoltCatch()
    {
        if(!this.boltCatch)
        {
            return
        }

        this.boltCatch.off('countdown')
        this.boltCatch.off('hud')
        this.boltCatch.off('catch')
        this.boltCatch.off('hit')
        this.boltCatch.off('miss')
        this.boltCatch.off('end')
        this.boltCatch.destroy()
        this.boltCatch = null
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
        this.sound.play('wipe', { pitch: 0.8 })
        this.sound.play('coin', { volume: 0.6 })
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
        this.sound.play('wipe', { pitch: 1 + Math.random() * 0.3, volume: 0.7 })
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
            this.sound.play('whoosh', { pitch: 0.7 })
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
        this.sound.play('whoosh', { pitch: 1.3 })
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
    pushAll(target, list)
    {
        for(let i = 0; i < list.length; i++)
        {
            target.push(list[i])
        }
    }

    // What is under the pointer: the egg, the pet, food or a mess
    pick()
    {
        const targets = this.targets
        targets.length = 0

        // Runs on every pointer move: plain pushes, no spreads or new arrays
        if(this.egg.isTappable())
        {
            this.pushAll(targets, this.egg.hitboxList)
        }
        else if(this.state === 'alive')
        {
            this.pushAll(targets, this.pet.hitboxList)
            if(this.food.isAvailable())
            {
                this.pushAll(targets, this.food.hitboxList)
            }
            this.mess.collectHitboxes(targets)
        }

        const hit = this.pointer.raycast(targets)
        if(!hit)
        {
            return null
        }

        const object = hit.object
        if(object === this.egg.hitbox)
        {
            return { kind: 'egg' }
        }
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

    clearHover()
    {
        this.setHovered(this.hovered, false)
        this.hovered = null
        this.trigger('cursor', [''])
    }

    setHovered(hit, hovered)
    {
        if(!hit)
        {
            return
        }

        if(hit.kind === 'egg')
        {
            this.egg.setHovered(hovered)
        }
        else if(hit.kind === 'pet')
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
            this.sound.play('annoyed')
            this.camera.shake(0.15)
            this.say('Hey! That\'s too much poking!')
            return
        }

        this.petState.apply({ joy: config.joy })
        this.petState.startle(0.25)
        this.pet.playEmote(part === 'head' ? 'Wave' : 'Yes', this.camera.instance.position)
        this.emitAtHead('hearts', 5)
        this.sound.play('chirp', { pitch: 0.85 + this.petState.stats.joy * 0.004 + Math.random() * 0.08, volume: 0.8 })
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
        else if(this.boltCatch && this.boltCatch.getLookPoint(this.lookPoint))
        {
            // Eyes on the next bolt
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
    // The egg is gone: the robot is ours
    hatch()
    {
        this.mess.clearAll()
        this.mess.resetTimer()

        this.setState('alive')
        this.trigger('stageChange', [this.petState.getStage().name])
        this.say('Hi! I\'m awake and ready to play.')
        this.save()
    }

    evolve(name)
    {
        const stage = this.petState.getStage()

        this.pet.setStageScale(stage.scale, true)
        if(this.state === 'alive' && this.sleep === 'awake')
        {
            this.pet.playEmote('Jump', this.camera.instance.position)
        }
        this.petState.startle(1)
        this.emitAtHead('confetti', 70)
        this.emitAtHead('sparkles', 24)
        this.sound.play('levelUp')
        this.camera.dollyIn(0.2, 1.4)

        this.trigger('stageChange', [name])
        this.say(`I grew up! I'm a ${name} now.`)
        this.save()
    }

    // Three beeps when a stat first dips low, then a long cooldown so it never nags.
    // Quiet when asleep, in the mini-game, hidden or not alive; Sound skips it when muted
    playLowAlert()
    {
        if(this.state !== 'alive' || this.sleep !== 'awake' || this.time.hidden || this.alertCooldown > 0)
        {
            return
        }
        this.alertCooldown = this.config.sound.alertCooldown
        this.sound.play('lowAlert')
    }

    die()
    {
        if(this.boltCatch)
        {
            this.exitMiniGame()
        }
        if(this.sleep !== 'awake')
        {
            this.sleep = 'awake'
            this.environment.setNight(false, 1)
            this.trigger('sleepChange', [false])
        }
        this.food.clear()
        this.pet.die()
        this.sound.play('death')
        this.camera.shake(0.3)
        this.setState('dead')
        this.say('Oh no! Your buddy powered down. Reboot to start over')
        this.save()
    }

    // Back to a fresh egg
    reboot()
    {
        this.hatchCall?.kill()
        this.hatchCall = null
        if(this.boltCatch)
        {
            this.exitMiniGame()
        }
        this.clearHover()
        this.mess.clearAll()
        this.food.clear()
        this.petState.reset()
        this.pet.hide()
        this.egg.reset()
        this.sound.play('pop', { pitch: 0.7 })
        this.setState('egg')
        this.trigger('stageChange', [this.petState.getStage().name])
        this.say('A fresh egg! Tap it to hatch your bot.')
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
        const hatched = this.state === 'alive' || this.state === 'dead' || this.state === 'minigame'

        this.storage.save({
            ...(hatched ? this.petState.serialize() : {}),
            hatched,
            lastSeen: Date.now(),
            muted: this.sound.muted,
            best: this.bestScore
        })
    }

    update(delta)
    {
        // Paused while the tab is hidden
        if(this.time.hidden)
        {
            return
        }

        this.alertCooldown = Math.max(0, this.alertCooldown - delta)

        // Autosave on real time
        this.saveTimer -= delta
        if(this.saveTimer <= 0)
        {
            this.saveTimer = this.config.storage.interval
            this.save()
        }

        // Simulation runs on scaled time, no new mess during a round
        const simDelta = delta * this.timeScale
        if(this.state === 'alive')
        {
            this.petState.update(simDelta, this.mess.items.length)
            this.mess.tick(simDelta, this.pet.model.position)
            this.updateSleep(delta)
        }
        else if(this.state === 'minigame')
        {
            this.petState.update(simDelta, this.mess.items.length)
            this.boltCatch?.update(delta)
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
        this.hatchCall?.kill()
        this.destroyBoltCatch()
        this.ui.off('action.game')
        this.ui.off('steer.game')
        this.ui.off('press.game')
        this.egg.off('charge.game')
        this.egg.off('open.game')
        this.egg.off('hatched.game')
        this.pet.off('arrive.game')
        this.pet.off('asleep.game')
        this.food.off('landed.game')
        this.mess.off('drop.game')
        this.mess.off('change.game')
        this.storage.off('save.game')
        this.pointer.off('down.game')
        this.pointer.off('move.game')
        this.pointer.off('up.game')
        this.pointer.off('click.game')
        this.mess.destroy()
    }
}
