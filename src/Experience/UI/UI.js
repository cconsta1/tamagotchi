import Experience from '../Experience.js'
import EventEmitter from '../Utils/EventEmitter.js'

// Owns all the DOM: loader, HUD, log. Talks to the game only through events
export default class UI extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.resources = this.experience.resources
        this.world = this.experience.world
        this.config = this.experience.config

        this.setElements()
        this.setLoader()
        this.setButtons()

        // Game events once the world exists
        this.world.on('ready.ui', () =>
        {
            this.setGameEvents()
            this.hideLoader()
        })
    }

    setElements()
    {
        const find = (name) => document.querySelector(`[data-ui="${name}"]`)

        this.elements = {
            loader: find('loader'),
            loaderFill: find('loaderFill'),
            loaderLabel: find('loaderLabel'),
            modeLabel: find('modeLabel'),
            stageLabel: find('stageLabel'),
            statusMessage: find('statusMessage'),
            modeButtons: [...document.querySelectorAll('[data-ui="modeButton"]')],
            actionButton: find('actionButton'),
            deployButton: find('deployButton'),
            rebootButton: find('rebootButton'),
            log: find('eventLog'),
            hatching: find('hatchingMessage')
        }

        // One meter per stat
        this.stats = {}
        for(const element of document.querySelectorAll('[data-stat]'))
        {
            this.stats[element.dataset.stat] = {
                element,
                meter: element.querySelector('.stat__meter'),
                fill: element.querySelector('.stat__fill'),
                value: element.querySelector('.stat__value')
            }
        }
    }

    // Loading screen
    setLoader()
    {
        this.resources.on('progress.ui', (ratio) =>
        {
            this.elements.loaderFill.style.transform = `scaleX(${ratio})`
            this.elements.loaderLabel.textContent = `Loading ${Math.round(ratio * 100)}%`
        })

        this.resources.on('error.ui', (source) =>
        {
            this.elements.loaderLabel.textContent = `Could not load ${source.name}`
        })
    }

    hideLoader()
    {
        this.elements.loaderFill.style.transform = 'scaleX(1)'
        this.elements.loaderLabel.textContent = 'Ready'
        this.elements.loader.classList.add('is-done')
    }

    // Every button becomes an 'action' event
    setButtons()
    {
        this.listeners = []
        const listen = (element, callback) =>
        {
            element.addEventListener('click', callback)
            this.listeners.push({ element, callback })
        }

        for(const button of this.elements.modeButtons)
        {
            listen(button, () =>
            {
                this.trigger('action', ['mode', button.dataset.mode])
            })
        }

        listen(this.elements.actionButton, () =>
        {
            this.trigger('action', ['perform'])
        })

        listen(this.elements.deployButton, () =>
        {
            this.trigger('action', ['deploy'])
        })

        listen(this.elements.rebootButton, () =>
        {
            this.trigger('action', ['reboot'])
        })
    }

    setGameEvents()
    {
        this.game = this.world.game

        this.game.on('stateChange.ui', (state) =>
        {
            this.setState(state)
        })

        this.game.on('modeChange.ui', (mode) =>
        {
            this.setMode(mode)
        })

        this.game.on('statsChange.ui', (stats) =>
        {
            this.setStats(stats)
        })

        this.game.on('stageChange.ui', (stage) =>
        {
            this.setStage(stage)
        })

        this.game.on('message.ui', (text) =>
        {
            this.setMessage(text)
        })

        // The game may have restored a save before we listened
        this.setState(this.game.state)
        this.setMode(this.game.mode)
        this.setStats(this.game.petState.stats)
        this.setStage(this.game.petState.getStage().name)
        this.setMessage(this.game.lastMessage)
    }

    setState(state)
    {
        this.elements.hatching.hidden = state !== 'hatching'
        this.elements.deployButton.disabled = state !== 'egg'
        this.elements.rebootButton.disabled = state !== 'dead'
        this.state = state

        if(state === 'egg' || state === 'hatching')
        {
            this.elements.stageLabel.textContent = 'egg'
        }
    }

    setMode(mode)
    {
        for(const button of this.elements.modeButtons)
        {
            button.classList.toggle('is-active', button.dataset.mode === mode)
        }
        this.elements.modeLabel.textContent = mode
    }

    setStats(stats)
    {
        for(const name in this.stats)
        {
            const value = Math.round(stats[name])
            const stat = this.stats[name]
            stat.fill.style.transform = `scaleX(${value / 100})`
            stat.value.textContent = value
            stat.meter.setAttribute('aria-valuenow', value)
            stat.element.classList.toggle('is-low', value < this.config.stats.low)
        }
    }

    setStage(stage)
    {
        const hatched = this.state === 'alive' || this.state === 'dead'
        this.elements.stageLabel.textContent = hatched ? stage : 'egg'
    }

    setMessage(text)
    {
        this.elements.statusMessage.textContent = text
        this.addLog(text)
    }

    addLog(text)
    {
        const item = document.createElement('li')
        const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        item.textContent = `${time} — ${text}`
        this.elements.log.prepend(item)

        // Keep the list short
        while(this.elements.log.children.length > this.config.log.maxEntries)
        {
            this.elements.log.lastElementChild.remove()
        }
    }

    update()
    {
    }

    destroy()
    {
        for(const { element, callback } of this.listeners)
        {
            element.removeEventListener('click', callback)
        }

        this.resources.off('progress.ui')
        this.resources.off('error.ui')
        this.world.off('ready.ui')

        if(this.game)
        {
            this.game.off('stateChange.ui')
            this.game.off('modeChange.ui')
            this.game.off('statsChange.ui')
            this.game.off('stageChange.ui')
            this.game.off('message.ui')
        }
    }
}
