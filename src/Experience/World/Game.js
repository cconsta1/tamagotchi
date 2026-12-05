import Experience from '../Experience.js'
import EventEmitter from '../Utils/EventEmitter.js'
import PetState from './Pet/PetState.js'

const LOW_MESSAGES = {
    fuel: 'My fuel cell is running low…',
    joy: 'I\'m feeling a bit bored…',
    shine: 'I could really use a polish…',
    charge: 'So… sleepy… need a charge…'
}

// Top-level state machine: egg -> hatching -> alive -> dead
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
        this.ui = this.experience.ui
        this.world = this.experience.world
        this.giftBox = this.world.giftBox
        this.pet = this.world.pet
        this.mess = this.world.mess
        this.particles = this.world.particles

        // Setup
        this.state = 'egg'
        this.mode = 'feed'
        this.lastMessage = 'Tap deploy to wake your bot.'
        this.timeScale = 1
        this.saveTimer = this.config.storage.interval
        this.petState = new PetState(this.config)

        this.setUIEvents()
        this.setGiftBoxEvents()
        this.setPetStateEvents()
        this.setStorage()
        this.setDebug()
    }

    // Buttons and keys arrive as 'action' events from the UI
    setUIEvents()
    {
        this.ui.on('action.game', (name, value) =>
        {
            this.handleAction(name, value)
        })
    }

    setGiftBoxEvents()
    {
        this.giftBox.on('hatchStart', () =>
        {
            this.setState('hatching')
            this.say('Egg wobbling… almost ready!')
        })

        this.giftBox.on('hatched', () =>
        {
            this.hatch()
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

        // Skip the box, bring the pet straight back
        this.petState.load(save)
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
    handleAction(name, value)
    {
        if(name === 'deploy')
        {
            this.giftBox.hatch()
        }
        else if(name === 'mode')
        {
            this.setMode(value)
        }
        else if(name === 'perform')
        {
            this.perform()
        }
        else if(name === 'reboot')
        {
            if(this.state === 'dead')
            {
                this.reboot()
            }
        }
    }

    setMode(mode)
    {
        this.mode = mode
        this.trigger('modeChange', [mode])
    }

    perform()
    {
        if(this.state !== 'alive')
        {
            return
        }

        const actions = this.config.actions

        if(this.mode === 'feed')
        {
            this.petState.apply(actions.feed)
            this.petState.startle(0.6)
            this.pet.playEmote('Jump')
            this.say('Yum, fresh fuel!')
        }
        else if(this.mode === 'play')
        {
            this.petState.apply(actions.play)
            this.pet.playEmote('Dance')
            this.say('Playtime! Mini dance unlocked')
        }
        else if(this.mode === 'clean')
        {
            this.mess.clearAll()
            this.petState.apply(actions.clean)
            this.pet.playEmote('ThumbsUp')
            this.say('All tidy and shiny')
        }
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
        const head = this.pet.model.position

        this.pet.setStageScale(stage.scale, true)
        this.pet.playEmote('Jump')
        this.petState.startle(1)
        this.particles.emit('confetti', { x: head.x, y: head.y + 2.4, z: head.z }, 70)
        this.particles.emit('sparkles', { x: head.x, y: head.y + 1.2, z: head.z }, 24)
        this.sound.play('popSound', { rate: 1.4 })

        this.trigger('stageChange', [name])
        this.say(`I grew up! I'm a ${name} now.`)
        this.save()
    }

    die()
    {
        this.pet.die()
        this.setState('dead')
        this.say('Oh no! Your buddy powered down. Reboot to start over')
        this.save()
    }

    // Back to a fresh gift box
    reboot()
    {
        this.mess.clearAll()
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
    // Status line, also written to the log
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
            this.mess.update(simDelta, this.pet.model)
        }

        this.pet.setMood(this.petState.getMood())
    }

    destroy()
    {
        this.ui.off('action.game')
        this.storage.off('save.game')
        this.mess.destroy()
    }
}
