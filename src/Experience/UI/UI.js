import * as THREE from 'three'
import Experience from '../Experience.js'
import EventEmitter from '../Utils/EventEmitter.js'

const KEYS = { Digit1: 'feed', Digit2: 'play', Digit3: 'clean', Digit4: 'sleep', Numpad1: 'feed', Numpad2: 'play', Numpad3: 'clean', Numpad4: 'sleep', KeyM: 'mute' }

// Owns all the DOM: loader, HUD, speech bubble, toast, log
// Talks to the game only through events: 'action' out, game events in
export default class UI extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.resources = this.experience.resources
        this.world = this.experience.world
        this.camera = this.experience.camera
        this.sizes = this.experience.sizes
        this.time = this.experience.time
        this.config = this.experience.config

        // Setup
        this.state = 'egg'
        this.bubble = { timer: 0, age: 0, position: new THREE.Vector3() }
        this.toast = { timer: 0 }

        this.setElements()
        this.setLoader()
        this.setButtons()
        this.setKeyboard()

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
            stageLabel: find('stageLabel'),
            bubble: find('bubble'),
            bubbleText: find('bubbleText'),
            toast: find('toast'),
            deployButton: find('deployButton'),
            rebootButton: find('rebootButton'),
            dock: find('dock'),
            sleepButton: find('sleepButton'),
            sleepLabel: find('sleepLabel'),
            muteButton: find('muteButton'),
            log: find('eventLog'),
            actionButtons: [...document.querySelectorAll('[data-action]')],
            dockButtons: [...document.querySelectorAll('.dock [data-action]')]
        }

        // One meter per stat
        this.stats = {}
        for(const element of document.querySelectorAll('[data-stat]'))
        {
            this.stats[element.dataset.stat] = {
                element,
                meter: element.querySelector('.stat__meter'),
                fill: element.querySelector('.stat__fill')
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

    // Every button with data-action becomes an 'action' event
    setButtons()
    {
        this.onButtonClick = (event) =>
        {
            this.trigger('action', [event.currentTarget.dataset.action])
        }

        for(const button of this.elements.actionButtons)
        {
            button.addEventListener('click', this.onButtonClick)
        }
    }

    // 1 to 4 for the dock, M to mute
    setKeyboard()
    {
        this.onKeyDown = (event) =>
        {
            const action = KEYS[event.code]
            const typing = event.target.closest && event.target.closest('input, textarea, select, .lil-gui')
            if(!action || typing || event.repeat || event.metaKey || event.ctrlKey || event.altKey)
            {
                return
            }

            this.trigger('action', [action])
        }
        window.addEventListener('keydown', this.onKeyDown)
    }

    setGameEvents()
    {
        this.game = this.world.game

        this.game.on('stateChange.ui', (state) =>
        {
            this.setState(state)
        })

        this.game.on('statsChange.ui', (stats) =>
        {
            this.setStats(stats)
        })

        this.game.on('stageChange.ui', (stage) =>
        {
            this.setStage(stage)
        })

        this.game.on('sleepChange.ui', (sleeping) =>
        {
            this.setSleeping(sleeping)
        })

        this.game.on('message.ui', (text) =>
        {
            this.setMessage(text)
        })

        this.game.on('cursor.ui', (cursor) =>
        {
            this.experience.canvas.style.cursor = cursor
        })

        this.game.on('muteChange.ui', (muted) =>
        {
            this.setMuted(muted)
        })

        // The game may have restored a save before we listened
        this.setState(this.game.state)
        this.setStats(this.game.petState.stats)
        this.setStage(this.game.petState.getStage().name)
        this.setSleeping(this.game.sleep !== 'awake')
        this.setMessage(this.game.lastMessage)
        this.setMuted(this.experience.sound.muted)
    }

    setState(state)
    {
        this.state = state

        this.elements.deployButton.hidden = state !== 'egg'
        this.elements.rebootButton.hidden = state !== 'dead'
        for(const button of this.elements.dockButtons)
        {
            button.disabled = state !== 'alive'
        }

        if(state === 'egg' || state === 'hatching')
        {
            this.elements.stageLabel.textContent = 'egg'
        }
    }

    setStats(stats)
    {
        for(const name in this.stats)
        {
            const value = Math.round(stats[name])
            const stat = this.stats[name]
            stat.fill.style.transform = `scaleX(${value / 100})`
            stat.meter.setAttribute('aria-valuenow', value)
            stat.element.classList.toggle('is-low', value < this.config.stats.low)
        }
    }

    setStage(stage)
    {
        const hatched = this.state === 'alive' || this.state === 'dead'
        this.elements.stageLabel.textContent = hatched ? stage : 'egg'
    }

    setSleeping(sleeping)
    {
        this.elements.sleepLabel.textContent = sleeping ? 'Wake' : 'Sleep'
        this.elements.sleepButton.classList.toggle('is-active', sleeping)
    }

    setMuted(muted)
    {
        const button = this.elements.muteButton
        button.classList.toggle('is-muted', muted)
        button.setAttribute('aria-pressed', String(muted))
        button.setAttribute('aria-label', muted ? 'Unmute sound (M)' : 'Mute sound (M)')
        button.title = button.getAttribute('aria-label')
    }

    // The robot says it in a bubble; before it exists, a toast says it
    setMessage(text)
    {
        const duration = this.config.log.bubbleBase + text.length * this.config.log.bubblePerChar
        const petVisible = this.state === 'alive' || this.state === 'dead'

        if(petVisible)
        {
            this.elements.bubbleText.textContent = text
            this.elements.bubble.classList.add('is-visible')
            this.bubble.timer = duration
            this.bubble.age = 0
        }
        else
        {
            this.elements.toast.textContent = text
            this.elements.toast.classList.add('is-visible')
            this.toast.timer = duration
        }

        this.addLog(text)
    }

    addLog(text)
    {
        const item = document.createElement('li')
        const time = document.createElement('time')
        time.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        item.append(time, text)
        this.elements.log.prepend(item)

        // Keep the list short
        while(this.elements.log.children.length > this.config.log.maxEntries)
        {
            this.elements.log.lastElementChild.remove()
        }
    }

    // Keep the bubble over the robot's head, count down bubble and toast
    update()
    {
        const delta = this.time.delta * 0.001

        if(this.toast.timer > 0)
        {
            this.toast.timer -= delta
            if(this.toast.timer <= 0)
            {
                this.elements.toast.classList.remove('is-visible')
            }
        }

        if(this.bubble.timer <= 0 || !this.game)
        {
            return
        }

        this.bubble.timer -= delta
        this.bubble.age += delta
        if(this.bubble.timer <= 0)
        {
            this.elements.bubble.classList.remove('is-visible')
            return
        }

        // Project the head anchor to the screen
        this.game.pet.headAnchor.getWorldPosition(this.bubble.position)
        this.bubble.position.project(this.camera.instance)
        const x = (this.bubble.position.x * 0.5 + 0.5) * this.sizes.width
        const y = (- this.bubble.position.y * 0.5 + 0.5) * this.sizes.height

        // Pop in during the first moments
        const scale = Math.min(1, 0.6 + this.bubble.age * 4)
        this.elements.bubble.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%) scale(${scale})`
    }

    destroy()
    {
        for(const button of this.elements.actionButtons)
        {
            button.removeEventListener('click', this.onButtonClick)
        }
        window.removeEventListener('keydown', this.onKeyDown)

        this.resources.off('progress.ui')
        this.resources.off('error.ui')
        this.world.off('ready.ui')

        if(this.game)
        {
            this.game.off('stateChange.ui')
            this.game.off('statsChange.ui')
            this.game.off('stageChange.ui')
            this.game.off('sleepChange.ui')
            this.game.off('message.ui')
            this.game.off('cursor.ui')
            this.game.off('muteChange.ui')
        }
    }
}
