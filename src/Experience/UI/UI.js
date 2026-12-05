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
            batteryFill: find('batteryFill'),
            batteryValue: find('batteryValue'),
            batteryMeter: find('batteryMeter'),
            statusMessage: find('statusMessage'),
            modeButtons: [...document.querySelectorAll('[data-ui="modeButton"]')],
            actionButton: find('actionButton'),
            deployButton: find('deployButton'),
            resetButton: find('resetButton'),
            log: find('eventLog'),
            hatching: find('hatchingMessage')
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

        listen(this.elements.resetButton, () =>
        {
            this.trigger('action', ['reset'])
        })
    }

    setGameEvents()
    {
        this.game = this.world.game

        this.game.on('stateChange.ui', (state) =>
        {
            this.elements.hatching.hidden = state !== 'hatching'
            this.elements.deployButton.disabled = state !== 'egg'
            this.elements.resetButton.disabled = state !== 'dead'
        })

        this.game.on('modeChange.ui', (mode) =>
        {
            this.setMode(mode)
        })

        this.game.on('batteryChange.ui', (level) =>
        {
            this.setBattery(level)
        })

        this.game.on('message.ui', (text) =>
        {
            this.elements.statusMessage.textContent = text
        })

        this.game.on('log.ui', (text) =>
        {
            this.addLog(text)
        })

        // Initial state
        this.setMode(this.game.mode)
        this.setBattery(this.game.petState.battery)
    }

    setMode(mode)
    {
        for(const button of this.elements.modeButtons)
        {
            button.classList.toggle('is-active', button.dataset.mode === mode)
        }
        this.elements.modeLabel.textContent = mode
    }

    setBattery(level)
    {
        const clamped = Math.max(0, Math.min(100, level))
        this.elements.batteryFill.style.transform = `scaleX(${clamped / 100})`
        this.elements.batteryFill.classList.toggle('is-low', clamped < 30)
        this.elements.batteryValue.textContent = `${Math.round(clamped)}%`
        this.elements.batteryMeter.setAttribute('aria-valuenow', Math.round(clamped))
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
            this.game.off('batteryChange.ui')
            this.game.off('message.ui')
            this.game.off('log.ui')
        }
    }
}
