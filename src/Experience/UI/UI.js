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
        this.captionTimer = 0
        this.found = new Set()
        this.lastFound = null
        this.hud = { score: - 1, health: - 1, seconds: - 1, multiplier: - 1 }

        this.setLogo()
        this.setBadges()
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
            this.elements.loader.classList.add('is-done')
        })
    }

    /**
     * Drawings
     */
    // The logo is drawn from outlines, so it is right before any font has loaded
    setLogo()
    {
        const word = (offsetY) =>
        {
            let x = 0
            let path = ''
            for(const letter of 'PETA')
            {
                const { advance, shapes } = glyphs.logo[letter]
                for(const contours of shapes)
                {
                    for(const points of contours)
                    {
                        for(let i = 0; i < points.length; i += 2)
                        {
                            path += `${i ? 'L' : 'M'}${Math.round(x + points[i])} ${Math.round(offsetY - points[i + 1])}`
                        }
                        path += 'Z'
                    }
                }
                x += advance
            }
            return { path, width: x }
        }
        const first = word(0)
        const line = (y, x, turn) => `<g transform="translate(${x} ${y}) rotate(${turn})"><path d="${first.path}" class="logo__halo"/><path d="${first.path}" class="logo__ink"/><path d="${first.path}" fill-rule="evenodd" class="logo__fill"/></g>`
        const svg = `<svg viewBox="-160 -960 ${Math.round(first.width + 620)} 1980">${line(0, 0, - 5)}${line(830, 300, - 5)}</svg>`
        this.elements.logo.innerHTML = svg
        this.elements.loaderLogo.innerHTML = svg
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
        this.elements.album.onclick = (event) =>
        {
            const { left, right, top, bottom } = this.elements.album.getBoundingClientRect()
            const outside = event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom
            if(event.target === this.elements.album && outside)
            {
                this.elements.album.close()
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
        albumNote.textContent = left ? 'Two snacks make a sticker. The first is the body, the second is the hat.' : 'Every single one. Wow.'
        const cells = []
        for(const body of FOODS)
        {
            for(const top of FOODS)
            {
                cells.push(this.createCell(body, top))
            }
        }
        albumGrid.replaceChildren(...cells)
        album.showModal()
        album.scrollTop = 0
    }

    createCell(body, top)
    {
        const cell = document.createElement('li')
        const key = `${body}-${top}`
        const isFound = this.found.has(key)
        cell.className = 'cell'
        if(isFound)
        {
            cell.classList.add('is-found')
            cell.style.backgroundColor = PAGES[(FOODS.indexOf(body) * 3 + FOODS.indexOf(top)) % PAGES.length]
            cell.innerHTML = `${toSVG(art.portrait(body, top), 120, 120, 'class="cell__art" aria-hidden="true"')}<span class="cell__name">${nameOf(body, top)}</span>`
            cell.classList.toggle('is-latest', key === this.lastFound)
            return cell
        }

        const snack = (name) => toSVG(art.item(name), 32, 32, 'class="cell__snack"')
        const recipe = body === top ? `${LABELS[body]}, twice` : `${LABELS[body]}, then ${LABELS[top]}`
        cell.innerHTML = `${toSVG(art.silhouette(), 120, 120, 'class="cell__art" aria-hidden="true"')}<span class="cell__recipe" aria-hidden="true">${snack(body)}${snack(top)}</span><span class="visually-hidden">Not found yet: ${recipe}</span>`
        return cell
    }

    update()
    {
        if(this.captionTimer > 0)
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
        const { album, albumButton, albumClose, albumGrid, badges, result, sheet } = this.elements
        albumButton.onclick = albumClose.onclick = album.onclick = result.onclose = null
        for(const dialog of [album, result])
        {
            if(dialog.open)
            {
                dialog.close()
            }
        }
        albumGrid.replaceChildren()
        badges.replaceChildren()
        sheet.replaceChildren()
        this.canvas.style.cursor = ''
    }
}
