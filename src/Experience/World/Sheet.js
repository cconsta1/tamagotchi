import * as THREE from 'three'
import gsap from 'gsap'
import Experience from '../Experience.js'
import EventEmitter from '../Utils/EventEmitter.js'
import { art } from '../Art/Art.js'
import glyphs from '../Art/glyphs.js'
import Sticker, { createSilhouetteMaterial } from './Sticker.js'

const LOGO = ['STICKER', 'BOT']
const TILE = [420, 200] // Pixels before the print repeats
const REST = 0.03 // Just above the card

// The sticker sheet: twelve things to peel. The UI's grid decides where the slots are
export default class Sheet extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.front = this.experience.front
        this.stage = this.experience.world.stage
        this.config = this.experience.config.sheet
        this.swatch = this.experience.config.palette.swatch
        this.unit = this.experience.config.stage.artUnit

        // Setup
        this.hidden = false
        this.away = { value: 0 } // 1 when it has slid off screen
        this.locked = false // Until there is a pet to stick things on
        this.group = new THREE.Group()
        this.front.add(this.group)

        this.setPrint()
        this.setPaper()
        this.setSlots()
        this.layout()
    }

    // The backing paper: the name printed across it, drawn from the lettering's outlines
    setPrint()
    {
        const canvas = document.createElement('canvas')
        canvas.width = TILE[0] * 2
        canvas.height = TILE[1] * 2
        const context = canvas.getContext('2d')
        context.fillStyle = this.swatch.sheet
        context.fillRect(0, 0, canvas.width, canvas.height)
        context.fillStyle = this.swatch.print

        const draw = (word, x, y, size) =>
        {
            for(const letter of word)
            {
                const { advance, shapes } = glyphs[letter]
                context.beginPath()
                for(const points of shapes.flat())
                {
                    for(let i = 0; i < points.length; i += 2)
                    {
                        const px = x + points[i] * size / 1000
                        const py = y - points[i + 1] * size / 1000
                        i === 0 ? context.moveTo(px, py) : context.lineTo(px, py)
                    }
                    context.closePath()
                }
                context.fill('evenodd')
                x += advance * size / 1000
            }
        }
        // The second row runs off one side and back in on the other
        const [first, second] = LOGO
        draw(first, 40, 140, 112)
        draw(second, 590, 140, 112)
        draw(first, 440, 340, 112)
        draw(first, 440 - canvas.width, 340, 112)
        draw(second, 160, 340, 112)

        this.print = new THREE.CanvasTexture(canvas)
        this.print.colorSpace = THREE.SRGBColorSpace
        this.print.wrapS = this.print.wrapT = THREE.RepeatWrapping
        this.print.repeat.set(1 / TILE[0], 1 / TILE[1]) // The card's uvs are its pixels
        this.print.anisotropy = 4
    }

    // A thick card. Built in pixels and scaled, so it only changes when the page does
    setPaper()
    {
        this.size = new THREE.Vector2()
        this.built = ''
        this.materials = [
            new THREE.MeshPhysicalMaterial({ map: this.print, roughness: 0.55, clearcoat: 0.25 }),
            new THREE.MeshPhysicalMaterial({ color: this.swatch.edge, roughness: 0.5, clearcoat: 0.3 })
        ]
        this.paper = new THREE.Mesh(new THREE.BufferGeometry(), this.materials)
        this.group.add(this.paper)
    }

    buildPaper(width, height, corner)
    {
        const key = `${width} ${height} ${corner}`
        if(key === this.built)
        {
            return
        }
        this.built = key

        const x = width / 2
        const y = height / 2
        const shape = new THREE.Shape()
        shape.absarc(x - corner, y - corner, corner, 0, Math.PI / 2)
        shape.absarc(corner - x, y - corner, corner, Math.PI / 2, Math.PI)
        shape.absarc(corner - x, corner - y, corner, Math.PI, Math.PI * 1.5)
        shape.absarc(x - corner, corner - y, corner, Math.PI * 1.5, Math.PI * 2)
        this.paper.geometry.dispose()
        this.paper.geometry = new THREE.ExtrudeGeometry(shape, { depth: 14, bevelSize: 3, bevelOffset: - 3, bevelThickness: 3, bevelSegments: 4 }).translate(0, 0, - 17)
    }

    // Each slot keeps a printed outline that shows once its sticker is gone
    setSlots()
    {
        this.slots = this.config.items.map((name) =>
        {
            const { map, geometry } = this.experience.resources.items[name]
            const ghost = new THREE.Mesh(geometry, createSilhouetteMaterial(map, this.swatch.hole))
            this.group.add(ghost)

            const slot = { name, ghost, sticker: null, x: 0, y: 0, reach: 0, scale: 1, timer: 0, away: false }
            slot.sticker = this.createSticker(slot)
            return slot
        })
    }

    createSticker(slot)
    {
        const sticker = new Sticker(slot.name, art.item(slot.name), { scale: slot.scale })
        sticker.setFront(true)
        this.group.add(sticker.group)
        return sticker
    }

    layout()
    {
        const { sheet, slots } = this.stage.layout
        const pixel = this.stage.unit

        const width = sheet.width * pixel
        const height = sheet.height * pixel
        const x = this.stage.toX(sheet.x) + width / 2
        const y = this.stage.toY(sheet.y) - height / 2
        this.size.set(width, height)
        this.buildPaper(sheet.width, sheet.height, Math.min(sheet.corner, sheet.height / 2))
        this.paper.position.set(x, y, 0)
        this.paper.scale.setScalar(pixel)
        this.slide()

        for(let i = 0; i < this.slots.length; i++)
        {
            const slot = this.slots[i]
            slot.x = this.stage.toX(slots[i].x)
            slot.y = this.stage.toY(slots[i].y)
            slot.reach = slots[i].size * pixel * 0.5
            slot.scale = slots[i].size * pixel * this.config.fill / (150 * this.unit)
            slot.ghost.position.set(slot.x, slot.y, 0.006)
            slot.ghost.scale.setScalar(slot.scale)
            if(slot.sticker && !slot.sticker.held)
            {
                slot.sticker.setScale(slot.scale)
                slot.sticker.place(slot.x, slot.y, REST, this.getTurn(i))
            }
        }
    }

    // Nobody lines stickers up perfectly
    getTurn(index)
    {
        return ((index * 37) % 11 - 5) * 0.018
    }

    /**
     * Hand
     */
    pick(x, y)
    {
        if(this.hidden || this.locked)
        {
            return null
        }

        for(let i = 0; i < this.slots.length; i++)
        {
            const slot = this.slots[i]
            if(slot.sticker && !slot.sticker.held && Math.abs(x - slot.x) < slot.reach && Math.abs(y - slot.y) < slot.reach)
            {
                return slot
            }
        }
        return null
    }

    grab(slot, x, y)
    {
        slot.sticker.grab(x, y)
        slot.sticker.group.position.z = this.experience.config.sticker.heldZ
        this.trigger('grab', [slot.name])
    }

    drag(slot, x, y, isTouch, delta)
    {
        const { sticker } = slot
        if(sticker.attached)
        {
            const progress = sticker.pull(x, y)
            this.trigger('peel', [progress])
            if(!sticker.attached)
            {
                this.trigger('off', [slot.name])
            }
            return
        }

        sticker.follow(x, y, isTouch, delta)
        this.trigger('carry', [slot, sticker.group.position.x, sticker.group.position.y])
    }

    release(slot, x, y, velocityX, velocityY, isTap)
    {
        const { sticker } = slot
        if(isTap || sticker.attached)
        {
            sticker.settle()
            sticker.setScale(slot.scale)
            sticker.place(slot.x, slot.y, REST, this.getTurn(this.slots.indexOf(slot))) // The screen may have turned while it was held
            this.trigger('settle')
            return
        }

        sticker.held = false
        this.trigger('drop', [slot, sticker.group.position.x, sticker.group.position.y, velocityX, velocityY])
    }

    tap(slot)
    {
        this.trigger('use', [slot])
    }

    getSlot(name)
    {
        return this.slots.find((slot) => slot.name === name)
    }

    // The sticker leaves for the world. With wait, the slot stays empty until restock()
    take(slot, wait = false)
    {
        const { sticker } = slot
        slot.sticker = null
        slot.away = wait
        slot.timer = this.config.refill
        sticker.setFront(false)
        return sticker
    }

    restock(name)
    {
        const slot = this.getSlot(name)
        slot.away = false
        slot.timer = Math.min(slot.timer, 0.3)
    }

    // Back where it came from
    putBack(slot)
    {
        const { sticker } = slot
        sticker.held = false
        gsap.killTweensOf(sticker.group.position)
        gsap.to(sticker.group.position, {
            x: slot.x,
            y: slot.y,
            duration: 0.25,
            ease: 'power3.out',
            onComplete: () =>
            {
                sticker.group.position.z = REST
                sticker.slap(this.getTurn(this.slots.indexOf(slot)))
            }
        })
    }

    // Slides off screen while a storm is on
    setHidden(hidden)
    {
        this.hidden = hidden
        gsap.killTweensOf(this.away)
        gsap.to(this.away, { value: hidden ? 1 : 0, duration: 0.55, ease: hidden ? 'power2.in' : 'power3.out', onUpdate: () => this.slide() })
    }

    // Off the nearest edge, by its own size, whatever the zoom is right now
    slide()
    {
        const { side } = this.stage.layout
        const { x, y } = this.size
        this.group.position.x = side ? this.away.value * (x + 1) : 0
        this.group.position.y = side ? 0 : - this.away.value * (y + 1)
        this.group.visible = this.away.value < 1
    }

    // Quiet sheet before the egg opens
    setLocked(locked)
    {
        this.locked = locked
        for(const slot of this.slots)
        {
            if(slot.sticker)
            {
                slot.sticker.group.visible = !locked
            }
        }
    }

    // Hand out fresh stickers one after another
    deal()
    {
        this.setLocked(false)
        for(let i = 0; i < this.slots.length; i++)
        {
            this.slots[i].sticker?.appear(this.slots[i].scale, i * 0.05)
        }
    }

    update(delta)
    {
        for(let i = 0; i < this.slots.length; i++)
        {
            const slot = this.slots[i]
            if(slot.sticker || slot.away)
            {
                continue
            }

            slot.timer -= delta
            if(slot.timer <= 0)
            {
                slot.sticker = this.createSticker(slot)
                slot.sticker.place(slot.x, slot.y, REST, this.getTurn(i))
                slot.sticker.appear(slot.scale)
                slot.sticker.group.visible = !this.locked
                this.trigger('printed')
            }
        }
    }

    destroy()
    {
        gsap.killTweensOf(this.away)
        for(const slot of this.slots)
        {
            slot.sticker?.destroy()
            slot.ghost.material.dispose()
        }
        this.paper.geometry.dispose()
        this.materials.forEach((material) => material.dispose())
        this.print.dispose()
        this.front.remove(this.group)
    }
}
