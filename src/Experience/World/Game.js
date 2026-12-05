import Experience from '../Experience.js'
import EventEmitter from '../Utils/EventEmitter.js'
import PetState from './Pet/PetState.js'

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
        this.ui = this.experience.ui
        this.world = this.experience.world
        this.giftBox = this.world.giftBox
        this.pet = this.world.pet
        this.mess = this.world.mess
        this.environment = this.world.environment

        // Setup
        this.state = 'egg'
        this.mode = 'feed'
        this.petState = new PetState(this.config)

        this.setUIEvents()
        this.setGiftBoxEvents()
        this.setPetStateEvents()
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
            this.log('Incubation sequence started')
        })

        this.giftBox.on('hatched', () =>
        {
            this.pet.spawn()
            this.petState.reset()
            this.mess.resetTimer()
            this.setState('alive')
            this.say('Your buddy just hatched! Give them something to do')
            this.say('Hi! I\'m awake and ready to play.')
            this.log('Your robot friend just said hello')
        })
    }

    setPetStateEvents()
    {
        this.petState.on('change', () =>
        {
            const level = this.petState.battery / this.config.battery.max
            this.pet.setSadness(1 - level)
            this.environment.setPowerLevel(level)
            this.trigger('batteryChange', [this.petState.battery])
        })

        this.petState.on('low', () =>
        {
            this.say('Battery getting low – snack time?')
        })

        this.petState.on('death', () =>
        {
            this.pet.die()
            this.setState('dead')
            this.say('Oh no! Your buddy powered down. Reset to revive')
        })
    }

    setDebug()
    {
        if(this.debug.active)
        {
            this.debugFolder = this.debug.ui.addFolder('Game')
            this.debugFolder.add(this.petState, 'battery').min(0).max(100).step(1).listen().disable()
            this.debugFolder.add({ drain: () => this.petState.setBattery(5) }, 'drain').name('drain battery')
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
        else if(name === 'reset')
        {
            this.reset()
        }
    }

    setMode(mode)
    {
        this.mode = mode
        this.trigger('modeChange', [mode])
        this.log(`${mode.charAt(0).toUpperCase()}${mode.slice(1)} mode armed`)
    }

    perform()
    {
        if(this.state !== 'alive')
        {
            return
        }

        this.log('Action sent to your buddy')

        if(this.mode === 'feed')
        {
            this.petState.feed()
            this.pet.playEmote('Jump')
            this.say('Battery topped up!')
        }
        else if(this.mode === 'play')
        {
            this.pet.playEmote('Dance')
            this.say('Playtime! Mini dance unlocked')
        }
        else if(this.mode === 'clean')
        {
            this.mess.clearAll()
            this.pet.playEmote('ThumbsUp')
            this.say('All tidy again')
        }
    }

    reset()
    {
        if(this.state !== 'dead')
        {
            return
        }

        this.mess.clearAll()
        this.mess.resetTimer()
        this.petState.reset()
        this.pet.revive()
        this.setState('alive')
        this.setMode('feed')
        this.say('Quick reboot complete. Keep caring!')
    }

    setState(state)
    {
        this.state = state
        this.trigger('stateChange', [state])
    }

    // Status line, also written to the log
    say(text)
    {
        this.trigger('message', [text])
        this.log(text)
    }

    log(text)
    {
        this.trigger('log', [text])
    }

    update(delta)
    {
        if(this.state !== 'alive' || this.time.hidden)
        {
            return
        }

        this.petState.update(delta)
        this.mess.update(delta, this.pet.model)
    }

    destroy()
    {
        this.ui.off('action.game')
        this.mess.destroy()
    }
}
