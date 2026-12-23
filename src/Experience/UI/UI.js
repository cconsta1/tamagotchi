import Experience from '../Experience.js'
import EventEmitter from '../Utils/EventEmitter.js'
import { art, FOODS, LABELS, nameOf, toSVG } from '../Art/Art.js'
import glyphs from '../Art/glyphs.js'

const BADGES = {
    tummy: { icon: 'ramen', label: 'Tummy', colour: '#ffe9a3' },
    fun: { icon: 'ball', label: 'Fun', colour: '#ffd3e3' },
    clean: { icon: 'soap', label: 'Clean', colour: '#c9f1ff' },
    rest: { icon: 'moon', label: 'Rest', colour: '#cdd6ff' }
}
const RADIUS = 58 // Badge, in its own drawing units
const TOOLS = { soap: 'Soap: wash it', ball: 'Ball: play catch', moon: 'Moon: put it to bed', storm: 'Storm cloud: shout it down' }
const BLANK = '#dde6f1'
const PAGES = ['#ffd90f', '#7fd4f7', '#ffb0cc', '#9fe5a6', '#ffbf80', '#c9f1ff', '#ffa3ad', '#cfc6ff']

// The only class that touches the DOM. It also measures the page, so CSS decides
// where the play area and the sticker sheet go and the 3D side follows
export default class UI extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.config = this.experience.config
        this.resources = this.experience.resources
        this.sizes = this.experience.sizes
        this.time = this.experience.time
        this.world = this.experience.world
        this.canvas = this.experience.canvas

        // Setup
        this.elements = {}
        for(const element of document.querySelectorAll('[data-ui]'))
        {
            this.elements[element.dataset.ui] = element
        }
        this.state = 'loading'
        this.isWaiting = false // For the tap that starts the game
        this.captionTimer = 0
        this.found = new Set()
        this.lastFound = null
        this.portraits = [] // Pictures the album is still waiting for
        this.hud = { score: - 1, health: - 1, seconds: - 1, multiplier: - 1 }

        this.setLogo()
        this.setBadges()
        this.setGuide()
        this.setSlots()
        this.setLoader()
        this.setButtons()
        this.setKeyboard()
        this.setDialogs()
        this.measure()
        this.setObserver()

        this.world.on('ready.ui', () =>
        {
            this.setGame()
            this.setStart()
        })
    }

    /**
     * Drawings
     */
    // The logo is drawn from outlines, so it is right before any font has loaded
    setLogo()
    {
        const draw = (word) =>
        {
            let x = 0
            let path = ''
            for(const letter of word)
            {
                const { advance, shapes } = glyphs[letter]
                for(const points of shapes.flat())
                {
                    for(let i = 0; i < points.length; i += 2)
                    {
                        path += `${i ? 'L' : 'M'}${Math.round(x + points[i])} ${Math.round(- points[i + 1])}`
                    }
                    path += 'Z'
                }
                x += advance
            }
            return { path, width: x }
        }
        const first = draw('STICKER')
        const second = draw('BOT')
        const line = ({ path }, x, y) => `<g transform="translate(${x} ${y}) rotate(-5)"><path d="${path}" class="logo__halo"/><path d="${path}" class="logo__ink"/><path d="${path}" fill-rule="evenodd" class="logo__fill"/></g>`
        const indent = first.width - second.width * 0.92
        const svg = `<svg viewBox="-170 -1270 ${Math.round(first.width + 340)} 2030">${line(first, 0, 0)}${line(second, indent, 600)}</svg>`
        this.elements.logo.innerHTML = svg
        this.elements.loaderLogo.innerHTML = svg
    }

    // The guide shows the same stickers you are about to peel
    setGuide()
    {
        for(const line of this.elements.guide.querySelectorAll('[data-icon]'))
        {
            line.insertAdjacentHTML('afterbegin', toSVG(art.item(line.dataset.icon), 56, 56, 'class="guide__icon" aria-hidden="true"'))
        }
    }

    openGuide()
    {
        const { guide } = this.elements
        if(guide.open || this.state === 'loading' || this.state === 'storm')
        {
            return
        }
        guide.showModal()
        guide.scrollTop = 0
    }

    // Round stickers. As a need drops, the corner folds back further
    setBadges()
    {
        this.badges = {}
        for(const name of this.config.stats.names)
        {
            const { icon, label, colour } = BADGES[name]
            const button = document.createElement('button')
            button.type = 'button'
            button.className = 'badge'
            button.dataset.action = `ask-${name}`
            button.innerHTML = `<svg viewBox="-70 -70 140 140" aria-hidden="true">
                <circle cx="2" cy="5" r="${RADIUS}" class="badge__print"/>
                <g class="badge__ghost" transform="scale(.6)">${art.item(icon).markup}</g>
                <clipPath id="badge-${name}"><path/></clipPath>
                <g transform="rotate(42)">
                    <g clip-path="url(#badge-${name})"><circle r="${RADIUS}" class="badge__paper"/><g transform="rotate(-42)"><circle r="${RADIUS - 9}" fill="${colour}"/><g transform="scale(.6)">${art.item(icon).markup}</g></g></g>
                    <path class="badge__fold"/>
                </g>
            </svg>`
            this.elements.badges.append(button)
            this.badges[name] = { button, label, clip: button.querySelector('clipPath path'), fold: button.querySelector('.badge__fold') }
            this.setBadge(name, this.config.stats.start[name])
        }
    }

    setBadge(name, value)
    {
        const { button, label, clip, fold } = this.badges[name]
        const peel = (1 - value / 100) * 1.1 // An empty one hangs on by half
        const x = RADIUS * (1 - Math.max(0.04, peel))
        const half = Math.sqrt(RADIUS * RADIUS - x * x)
        clip.setAttribute('d', `M-80 -80H${x}V80H-80Z`)
        fold.setAttribute('d', `M${x} ${- half}A${RADIUS} ${RADIUS} 0 ${x < 0 ? 1 : 0} 0 ${x} ${half}Z`)
        button.setAttribute('aria-label', `${label} ${value} out of 100`)
        button.classList.toggle('is-low', value < this.config.stats.low)
    }

    // Invisible buttons over the stickers: they hold the grid, the focus ring and the
    // names for a screen reader. Fingers go straight through to the canvas
    setSlots()
    {
        this.slots = this.config.sheet.items.map((name) =>
        {
            const button = document.createElement('button')
            button.type = 'button'
            button.className = 'slot'
            button.dataset.action = name
            button.setAttribute('aria-label', TOOLS[name] ?? `Feed ${LABELS[name]}`)
            this.elements.sheet.append(button)
            return button
        })
    }

    /**
     * Layout
     */
    measure()
    {
        const read = (element) =>
        {
            const { left, top, width, height } = element.getBoundingClientRect()
            return { x: left, y: top, width, height }
        }
        const sheet = read(this.elements.sheet)
        sheet.corner = parseFloat(getComputedStyle(this.elements.sheet).borderTopLeftRadius) || 20
        const play = read(this.elements.play)
        this.layout = {
            width: this.sizes.width,
            height: this.sizes.height,
            side: getComputedStyle(this.elements.app).getPropertyValue('--side').trim() === '1',
            play,
            open: { x: 0, y: play.y, width: this.sizes.width, height: this.sizes.height - play.y }, // Without the sheet
            sheet,
            slots: this.slots.map((slot) =>
            {
                const { x, y, width, height } = read(slot)
                return { x: x + width / 2, y: y + height / 2, size: Math.min(width, height) }
            })
        }
    }

    // The boxes can change without the window doing so: Safari may run us before the
    // stylesheet has landed, and toolbars come and go. Ask for a new layout when they do
    setObserver()
    {
        this.observer = new ResizeObserver(() =>
        {
            this.trigger('layout')
        })
        this.observer.observe(this.elements.app)
        this.observer.observe(this.elements.play)
        this.observer.observe(this.elements.sheet)
        this.observer.observe(this.slots[0])
    }

    resize()
    {
        this.measure()
    }

    /**
     * Loading
     */
    setLoader()
    {
        this.resources.on('progress.ui', (ratio) =>
        {
            this.elements.loaderFill.style.transform = `scaleX(${ratio})`
        })
        this.resources.on('error.ui', () =>
        {
            this.elements.loaderLabel.textContent = 'A sticker got stuck. Check your connection and reload.'
        })
    }

    /**
     * Input
     */
    // Phones and tablets only allow sound after a tap, and this game is all dragging.
    // So ask for that one tap first. A mouse or a key unlocks it without asking
    setStart()
    {
        const { loader, start } = this.elements
        this.isWaiting = window.matchMedia('(pointer: coarse)').matches
        loader.classList.add(this.isWaiting ? 'is-waiting' : 'is-done')
        start.onclick = () =>
        {
            this.isWaiting = false
            loader.classList.add('is-done')
        }
    }

    setButtons()
    {
        // One listener for every button that is an action
        this.onClick = (event) =>
        {
            const button = event.target.closest('[data-action]')
            if(!button)
            {
                return
            }
            const { action } = button.dataset
            if(action === 'stormAgain' || action === 'stormDone')
            {
                this.answered = true
                this.elements.result.close()
            }
            this.trigger('action', [action])
        }
        document.addEventListener('click', this.onClick)

        this.elements.albumButton.onclick = () => this.openAlbum()
        this.elements.albumClose.onclick = () => this.elements.album.close()
        this.elements.albumGuide.onclick = () =>
        {
            this.elements.album.close()
            this.openGuide()
        }
        this.elements.guideButton.onclick = () => this.openGuide()
        this.elements.guideClose.onclick = () => this.elements.guide.close()
    }

    setKeyboard()
    {
        this.onKeyDown = (event) =>
        {
            if(event.repeat || event.metaKey || event.ctrlKey || event.altKey || document.querySelector('dialog[open]'))
            {
                return
            }
            if(event.code === 'KeyM')
            {
                this.trigger('action', ['toggleMute'])
            }
            else if(event.code === 'KeyA')
            {
                this.openAlbum()
            }
            else if(event.code === 'KeyH')
            {
                this.openGuide()
            }
            else if(this.state === 'storm' && event.code === 'Escape')
            {
                this.trigger('action', ['stopStorm'])
            }
            else if(this.state === 'storm' && event.code === 'Space')
            {
                event.preventDefault()
                this.trigger('action', ['lob'])
            }
        }
        window.addEventListener('keydown', this.onKeyDown)
    }

    setDialogs()
    {
        // A click on the backdrop lands on the dialog itself
        for(const dialog of [this.elements.album, this.elements.guide])
        {
            dialog.onclick = (event) =>
            {
                const { left, right, top, bottom } = dialog.getBoundingClientRect()
                const outside = event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom
                if(event.target === dialog && outside)
                {
                    dialog.close()
                }
            }
        }

        // Escape closes the result too, which means Done
        this.elements.result.onclose = () =>
        {
            if(!this.answered)
            {
                this.trigger('action', ['stormDone'])
            }
        }
    }

    /**
     * From the game
     */
    setGame()
    {
        const { game } = this.world
        game.on('stateChange.ui', (state) =>
        {
            this.setState(state)
        })
        game.on('statsChange.ui', (stats) =>
        {
            for(const name in this.badges)
            {
                this.setBadge(name, stats[name])
            }
        })
        game.on('message.ui', (text) =>
        {
            this.say(text)
        })
        game.on('albumChange.ui', (found) =>
        {
            this.setFound(found)
        })
        game.on('muteChange.ui', (muted) =>
        {
            this.elements.mute.setAttribute('aria-pressed', muted)
        })
        game.on('cursor.ui', (cursor) =>
        {
            this.canvas.style.cursor = cursor
        })
        game.on('miniGameHud.ui', (hud) =>
        {
            this.setRound(hud)
        })
        game.on('miniGameEnd.ui', (result) =>
        {
            this.showResult(result)
        })
    }

    setState(state)
    {
        this.state = state
        this.elements.app.dataset.state = state
        const playing = state === 'alive'
        for(const slot of this.slots)
        {
            slot.disabled = !playing
        }
    }

    say(text)
    {
        const { caption } = this.elements
        const { base, perCharacter } = this.config.captions
        caption.textContent = text
        caption.classList.remove('is-shown')
        void caption.offsetWidth // Restart the slap when one message follows another
        caption.classList.add('is-shown')
        this.captionTimer = base + text.length * perCharacter
    }

    // Runs every frame of a round, so only write what changed
    setRound({ score, health, seconds, multiplier })
    {
        const { hud, elements } = this
        if(score !== hud.score)
        {
            hud.score = score
            elements.roundScore.textContent = score
        }
        if(health !== hud.health)
        {
            hud.health = health
            elements.roundFill.style.transform = `scaleX(${health})`
            elements.roundCloud.setAttribute('aria-valuenow', Math.round(health * 100))
        }
        if(seconds !== hud.seconds)
        {
            hud.seconds = seconds
            elements.roundTime.textContent = seconds
            elements.roundTime.parentElement.classList.toggle('is-late', seconds <= 5)
        }
        if(multiplier !== hud.multiplier)
        {
            hud.multiplier = multiplier
            elements.roundTimes.textContent = multiplier > 1 ? ` x${multiplier}` : ''
        }
    }

    showResult({ won, score, best, isBest, hits })
    {
        const { result, resultTitle, resultScore, resultNote } = this.elements
        this.answered = false
        resultTitle.textContent = won ? 'Clear skies!' : 'Rained out'
        resultScore.textContent = score
        resultNote.textContent = isBest ? `New best, ${hits} hits` : `${hits} hits, best ${best}`
        result.showModal()
    }

    /**
     * Album
     */
    setFound(found)
    {
        const before = this.found
        this.found = new Set(found)
        for(const key of this.found)
        {
            if(!before.has(key))
            {
                this.lastFound = key
            }
        }
        const total = FOODS.length ** 2
        this.elements.albumCount.textContent = `${this.found.size}/${total}`
        this.elements.albumButton.setAttribute('aria-label', `Album, ${this.found.size} of ${total} found`)
        this.elements.albumButton.classList.remove('is-new')
        if(before.size && this.found.size > before.size)
        {
            void this.elements.albumButton.offsetWidth
            this.elements.albumButton.classList.add('is-new')
        }
    }

    openAlbum()
    {
        const { album, albumGrid, albumNote } = this.elements
        if(album.open || this.state === 'loading' || this.state === 'storm')
        {
            return
        }

        const left = FOODS.length ** 2 - this.found.size
        albumNote.textContent = left ? 'Two snacks make a robot. The first is the body, the second is the hat.' : 'Every single one. Wow.'
        const cells = []
        for(const body of FOODS)
        {
            for(const top of FOODS)
            {
                cells.push(this.createCell(body, top))
            }
        }
        albumGrid.replaceChildren(...cells)
        this.portraits = [...albumGrid.querySelectorAll('img')]
        album.showModal()
        album.scrollTop = 0
    }

    createCell(body, top)
    {
        const cell = document.createElement('li')
        const key = `${body}-${top}`
        const isFound = this.found.has(key)
        cell.className = 'cell'
        const paper = isFound ? PAGES[(FOODS.indexOf(body) * 3 + FOODS.indexOf(top)) % PAGES.length] : BLANK
        cell.style.backgroundColor = paper
        const picture = `<img class="cell__art" alt="" width="112" height="112" data-paper="${paper}" data-portrait="${isFound ? key : 'unknown'}">`
        if(isFound)
        {
            cell.classList.add('is-found')
            cell.innerHTML = `${picture}<span class="cell__name">${nameOf(body, top)}</span>`
            cell.classList.toggle('is-latest', key === this.lastFound)
            return cell
        }

        const snack = (name) => toSVG(art.item(name), 32, 32, 'class="cell__snack"')
        const recipe = body === top ? `${LABELS[body]}, twice` : `${LABELS[body]}, then ${LABELS[top]}`
        cell.innerHTML = `${picture}<span class="cell__recipe" aria-hidden="true">${snack(body)}${snack(top)}</span><span class="visually-hidden">Not found yet: ${recipe}</span>`
        return cell
    }

    // Robots are photographed a couple at a time, so opening the album never stutters
    developPortraits()
    {
        const { portraits } = this.world
        let fresh = 0
        while(this.portraits.length && fresh < 2)
        {
            const image = this.portraits.shift()
            const key = image.dataset.portrait
            fresh += portraits.has(key) ? 0 : 1
            image.src = portraits.get(key, image.dataset.paper)
        }
    }

    update()
    {
        if(this.portraits.length)
        {
            this.developPortraits()
        }

        if(this.captionTimer > 0 && !this.isWaiting)
        {
            this.captionTimer -= this.time.delta * 0.001
            if(this.captionTimer <= 0)
            {
                this.elements.caption.classList.remove('is-shown')
            }
        }
    }

    destroy()
    {
        this.observer.disconnect()
        this.world.off('ready.ui')
        this.resources.off('progress.ui')
        this.resources.off('error.ui')
        document.removeEventListener('click', this.onClick)
        window.removeEventListener('keydown', this.onKeyDown)
        const { album, albumButton, albumClose, albumGrid, albumGuide, badges, guide, guideButton, guideClose, result, sheet, start } = this.elements
        albumButton.onclick = albumClose.onclick = albumGuide.onclick = album.onclick = result.onclose = null
        start.onclick = guide.onclick = guideButton.onclick = guideClose.onclick = null
        guide.querySelectorAll('.guide__icon').forEach((icon) => icon.remove())
        for(const dialog of [album, guide, result])
        {
            if(dialog.open)
            {
                dialog.close()
            }
        }
        albumGrid.replaceChildren()
        this.portraits.length = 0
        badges.replaceChildren()
        sheet.replaceChildren()
        this.canvas.style.cursor = ''
    }
}
