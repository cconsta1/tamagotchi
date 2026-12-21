import * as THREE from 'three'
import Experience from '../Experience.js'
import EventEmitter from '../Utils/EventEmitter.js'

const KEYS = { Digit1: 'feed', Digit2: 'play', Digit3: 'clean', Digit4: 'sleep', Numpad1: 'feed', Numpad2: 'play', Numpad3: 'clean', Numpad4: 'sleep', KeyM: 'mute', Escape: 'quit' }
const STEER_KEYS = { ArrowLeft: - 1, KeyA: - 1, ArrowRight: 1, KeyD: 1 }
const SVG_NS = 'http://www.w3.org/2000/svg'
const PIXEL_HEART = 'M1 0h2v1h1V0h2v1h1v2h-1v1h-1v1h-1v1H3V5H2V4H1V3H0V1h1z'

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
        this.countdown = { timer: 0 }
        this.steer = { left: false, right: false, axis: 0 }
        this.mini = { score: - 1, multiplier: - 1, timeLeft: - 1 }
        this.statValues = {}
        this.cursor = { index: 0, visible: false }

        this.setElements()
        this.setStats()
        this.setStatus()
        this.setLoader()
        this.setButtons()
        this.setKeys()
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
            hud: find('hud'),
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
            miniHud: find('miniHud'),
            miniScore: find('miniScore'),
            miniCombo: find('miniCombo'),
            miniTime: find('miniTime'),
            miniTimeLabel: find('miniTimeLabel'),
            countdown: find('countdown'),
            miniEnd: find('miniEnd'),
            miniEndBadge: find('miniEndBadge'),
            miniEndScore: find('miniEndScore'),
            miniEndBest: find('miniEndBest'),
            miniEndStats: find('miniEndStats'),
            playAgainButton: find('playAgainButton'),
            log: find('eventLog'),
            actionButtons: [...document.querySelectorAll('[data-action]')],
            dockButtons: [...document.querySelectorAll('.dock [data-action]')],
            keys: [...document.querySelectorAll('[data-key]')]
        }
    }

    // One LCD meter per stat: a row of chunky blocks, or pixel hearts for Joy
    setStats()
    {
        const count = this.config.hud.segments
        this.stats = {}

        for(const element of document.querySelectorAll('[data-stat]'))
        {
            const meter = element.querySelector('.stat__meter')
            const segments = []
            for(let i = 0; i < count; i++)
            {
                const segment = element.dataset.segment === 'heart' ? this.createHeart() : document.createElement('i')
                segment.classList.add('segment', 'is-lit')
                meter.append(segment)
                segments.push(segment)
            }

            this.stats[element.dataset.stat] = { element, meter, segments, lit: count }
        }
    }

    createHeart()
    {
        const svg = document.createElementNS(SVG_NS, 'svg')
        svg.setAttribute('viewBox', '0 0 7 6')
        svg.setAttribute('aria-hidden', 'true')
        svg.classList.add('pixel', 'segment--heart')

        const path = document.createElementNS(SVG_NS, 'path')
        path.setAttribute('d', PIXEL_HEART)
        svg.append(path)
        return svg
    }

    // The status strip: unlit icons that light up, like the original toy's top row
    setStatus()
    {
        this.status = {}
        for(const element of document.querySelectorAll('[data-status]'))
        {
            this.status[element.dataset.status] = { element, on: false }
        }
    }

    setStatusIcon(name, on)
    {
        const item = this.status[name]
        if(item.on === on)
        {
            return
        }

        item.on = on
        item.element.classList.toggle('is-on', on)
        item.element.setAttribute('aria-hidden', String(!on))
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
            // A tap on the dock moves the A/B cursor there too
            const index = this.elements.dockButtons.indexOf(event.currentTarget)
            if(index !== - 1)
            {
                this.cursor.index = index
                this.showCursor(this.cursor.visible)
            }

            this.trigger('action', [event.currentTarget.dataset.action])
        }

        for(const button of this.elements.actionButtons)
        {
            button.addEventListener('click', this.onButtonClick)
        }
    }

    // A, B and C device keys
    setKeys()
    {
        this.onKeyClick = (event) =>
        {
            this.pressKey(event.currentTarget.dataset.key)
        }

        for(const key of this.elements.keys)
        {
            key.addEventListener('click', this.onKeyClick)
        }
    }

    // A cycles the dock, B confirms whatever the screen offers, C backs out or mutes
    pressKey(key)
    {
        const state = this.state
        this.trigger('press', [key]) // The game answers with the key's blip

        if(key === 'a')
        {
            if(state === 'alive')
            {
                if(this.cursor.visible)
                {
                    this.cursor.index = (this.cursor.index + 1) % this.elements.dockButtons.length
                }
                this.showCursor(true)
            }
            return
        }

        if(key === 'b')
        {
            if(state === 'egg')
            {
                this.trigger('action', ['deploy'])
            }
            else if(state === 'dead')
            {
                this.trigger('action', ['reboot'])
            }
            else if(state === 'minigame' && !this.elements.miniEnd.hidden)
            {
                this.trigger('action', ['playAgain'])
            }
            else if(state === 'alive' && !this.cursor.visible)
            {
                this.showCursor(true)
            }
            else if(state === 'alive')
            {
                this.trigger('action', [this.elements.dockButtons[this.cursor.index].dataset.action])
            }
            return
        }

        if(state === 'minigame')
        {
            this.trigger('action', [this.elements.miniEnd.hidden ? 'quit' : 'playDone'])
        }
        else if(this.cursor.visible)
        {
            this.showCursor(false)
        }
        else
        {
            this.trigger('action', ['mute'])
        }
    }

    showCursor(visible)
    {
        this.cursor.visible = visible
        this.elements.dock.classList.toggle('has-cursor', visible)
        const buttons = this.elements.dockButtons
        for(let i = 0; i < buttons.length; i++)
        {
            buttons[i].classList.toggle('is-selected', visible && i === this.cursor.index)
        }
    }

    // 1 to 4 for the dock, M to mute, arrows or A and D to steer in Bolt Catch
    setKeyboard()
    {
        this.onKeyDown = (event) =>
        {
            const typing = event.target.closest && event.target.closest('input, textarea, select, .lil-gui')
            if(typing || event.metaKey || event.ctrlKey || event.altKey)
            {
                return
            }

            if(this.setSteerKey(event.code, true))
            {
                event.preventDefault()
                return
            }

            const action = KEYS[event.code]
            if(action && !event.repeat)
            {
                this.trigger('action', [action])
            }
        }

        this.onKeyUp = (event) =>
        {
            this.setSteerKey(event.code, false)
        }

        // Let go of everything when the window loses focus
        this.onBlur = () =>
        {
            this.setSteerKey('ArrowLeft', false)
            this.setSteerKey('ArrowRight', false)
        }

        window.addEventListener('keydown', this.onKeyDown)
        window.addEventListener('keyup', this.onKeyUp)
        window.addEventListener('blur', this.onBlur)
    }

    // Returns true when the key steers
    setSteerKey(code, pressed)
    {
        const direction = STEER_KEYS[code]
        if(!direction || (pressed && this.state !== 'minigame'))
        {
            return false
        }

        this.steer[direction < 0 ? 'left' : 'right'] = pressed
        const axis = (this.steer.right ? 1 : 0) - (this.steer.left ? 1 : 0)
        if(axis !== this.steer.axis)
        {
            this.steer.axis = axis
            this.trigger('steer', [axis])
        }
        return true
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
            this.updateStats(stats)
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

        this.game.on('miniGameStart.ui', () =>
        {
            this.startMiniGame()
        })

        this.game.on('miniGameCountdown.ui', (count) =>
        {
            this.setCountdown(count)
        })

        this.game.on('miniGameHud.ui', (hud) =>
        {
            this.setMiniHud(hud)
        })

        this.game.on('miniGameEnd.ui', (result) =>
        {
            this.showMiniEnd(result)
        })

        this.game.on('messChange.ui', (count) =>
        {
            this.setStatusIcon('mess', count > 0)
        })

        // The game may have restored a save before we listened
        this.setState(this.game.state)
        this.updateStats(this.game.petState.stats)
        this.setStatusIcon('mess', this.game.mess.items.length > 0)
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
        this.elements.dock.hidden = state === 'minigame'
        this.elements.hud.classList.toggle('is-minigame', state === 'minigame')
        this.elements.hud.classList.toggle('is-dead', state === 'dead')
        this.elements.hud.classList.toggle('is-unhatched', state === 'egg' || state === 'hatching')

        // The cursor only means something while the dock works
        if(state !== 'alive' && this.cursor.visible)
        {
            this.showCursor(false)
        }

        if(state === 'egg' || state === 'hatching')
        {
            this.elements.stageLabel.textContent = 'egg'
        }

        // Bolt Catch pieces only during a round
        if(state !== 'minigame')
        {
            this.elements.miniHud.hidden = true
            this.elements.miniEnd.hidden = true
            this.elements.countdown.classList.remove('is-visible')
        }
    }

    /**
     * Bolt Catch
     */
    startMiniGame()
    {
        this.mini.score = - 1
        this.mini.multiplier = - 1
        this.mini.timeLeft = - 1
        this.elements.miniEnd.hidden = true
        this.elements.miniHud.hidden = false
        this.setMiniHud({ score: 0, combo: 0, multiplier: 1, timeLeft: this.config.miniGame.duration, progress: 0 })
    }

    // Restart the pop animation for every number
    setCountdown(count)
    {
        const element = this.elements.countdown
        element.textContent = count === 0 ? 'Go!' : String(count)
        element.classList.remove('is-visible')
        void element.offsetWidth
        element.classList.add('is-visible')
        this.countdown.timer = this.config.miniGame.countdownStep
    }

    // Only touch the DOM when something changed
    setMiniHud(hud)
    {
        const mini = this.mini
        const elements = this.elements

        if(hud.score !== mini.score)
        {
            mini.score = hud.score
            elements.miniScore.textContent = hud.score
        }

        if(hud.multiplier !== mini.multiplier)
        {
            const bumped = hud.multiplier > mini.multiplier && mini.multiplier > 0
            mini.multiplier = hud.multiplier
            elements.miniCombo.textContent = `x${hud.multiplier}`
            elements.miniCombo.classList.remove('is-bumped')
            if(bumped)
            {
                void elements.miniCombo.offsetWidth
                elements.miniCombo.classList.add('is-bumped')
            }
        }

        if(hud.timeLeft !== mini.timeLeft)
        {
            mini.timeLeft = hud.timeLeft
            elements.miniTimeLabel.textContent = `${hud.timeLeft}s`
        }

        elements.miniTime.style.transform = `scaleX(${1 - hud.progress})`
    }

    showMiniEnd(result)
    {
        const elements = this.elements
        elements.miniHud.hidden = true
        elements.miniEndScore.textContent = result.score
        elements.miniEndBest.textContent = `Best ${result.best}`
        elements.miniEndBadge.hidden = !(result.isBest && result.score > 0)

        const lines = [
            `${result.caught} caught`,
            `${result.bestCombo} best combo`,
            `${result.hits} bonks`,
            `+${result.joy} joy`
        ]
        elements.miniEndStats.replaceChildren(...lines.map((line) =>
        {
            const item = document.createElement('li')
            item.textContent = line
            return item
        }))

        elements.miniEnd.hidden = false
        elements.playAgainButton.focus({ preventScroll: true })
    }

    updateStats(stats)
    {
        const count = this.config.hud.segments

        for(const name in this.stats)
        {
            const value = Math.round(stats[name])
            const previous = this.statValues[name]
            const stat = this.stats[name]
            this.statValues[name] = value

            // Any charge left keeps at least one segment lit, so empty really means zero
            const lit = Math.ceil(value / 100 * count)
            if(lit !== stat.lit)
            {
                stat.lit = lit
                for(let i = 0; i < count; i++)
                {
                    stat.segments[i].classList.toggle('is-lit', i < lit)
                }
            }

            stat.meter.setAttribute('aria-valuenow', value)
            stat.element.classList.toggle('is-low', value < this.config.stats.low)

            // A real boost (not decay noise) pops the icon
            if(previous !== undefined && value - previous >= 3)
            {
                stat.element.classList.remove('is-up')
                void stat.element.offsetWidth
                stat.element.classList.add('is-up')
            }
        }

        // Same rules as PetState: hungry under low, sick while Fuel or Charge is empty
        this.setStatusIcon('hunger', stats.fuel < this.config.stats.low)
        this.setStatusIcon('sick', stats.fuel <= 0 || stats.charge <= 0)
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
        this.setStatusIcon('sleep', sleeping)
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
        const petVisible = this.state === 'alive' || this.state === 'dead' || this.state === 'minigame'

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

        if(this.countdown.timer > 0)
        {
            this.countdown.timer -= delta
            if(this.countdown.timer <= 0)
            {
                this.elements.countdown.classList.remove('is-visible')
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
        for(const key of this.elements.keys)
        {
            key.removeEventListener('click', this.onKeyClick)
        }
        window.removeEventListener('keydown', this.onKeyDown)
        window.removeEventListener('keyup', this.onKeyUp)
        window.removeEventListener('blur', this.onBlur)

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
            this.game.off('miniGameStart.ui')
            this.game.off('miniGameCountdown.ui')
            this.game.off('miniGameHud.ui')
            this.game.off('miniGameEnd.ui')
            this.game.off('messChange.ui')
        }
    }
}
