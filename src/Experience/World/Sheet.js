import * as THREE from 'three'
import gsap from 'gsap'
import Experience from '../Experience.js'
import EventEmitter from '../Utils/EventEmitter.js'
import { art, ITEM_BOX } from '../Art/Art.js'
import glyphs from '../Art/glyphs.js'
import Sticker, { createArtPlane, createStickerMaterial, sceneTint } from './Sticker.js'

const vertexShader = /* glsl */`
    uniform vec2 uSize;
    varying vec2 vPoint;
    void main()
    {
        vPoint = position.xy * uSize;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
`

// Backing paper: rounded, inked, with the name printed across it on a slant
const fragmentShader = /* glsl */`
    uniform sampler2D uPrint;
    uniform vec2 uSize;
    uniform float uCorner;
    uniform float uLine;
    uniform float uShadow;
    uniform vec3 uPaper;
    uniform vec3 uInk;
    uniform vec3 uPrintColour;
    uniform vec3 uTint;
    varying vec2 vPoint;

    void main()
    {
        vec2 q = abs(vPoint) - uSize * 0.5 + uCorner;
        float distance = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uCorner;
        float edge = fwidth(distance);
        float inside = 1.0 - smoothstep(- edge, edge, distance);
        if(inside < 0.01)
        {
            discard;
        }

        vec2 uv = mat2(0.97, 0.242, - 0.242, 0.97) * vPoint * vec2(0.5, 1.0) * 0.95;
        vec3 colour = mix(uPaper, uPrintColour, texture2D(uPrint, uv).r);
        colour = mix(colour, uInk, smoothstep(- uLine - edge, - uLine + edge, distance));
        gl_FragColor = vec4(mix(colour * uTint, uInk, uShadow), inside * mix(1.0, 0.22, uShadow));
        #include <colorspace_fragment>
    }
`

// The sticker sheet: twelve things to peel. The UI's grid decides where the slots are
export default class Sheet extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.scene = this.experience.scene
        this.stage = this.experience.world.stage
        this.config = this.experience.config.sheet
        this.swatch = this.experience.config.palette.swatch
        this.unit = this.experience.config.stage.artUnit

        // Setup
        this.hidden = false
        this.away = { value: 0 } // 1 when it has slid off screen
        this.locked = false // Until there is a pet to stick things on
        this.group = new THREE.Group()
        this.scene.add(this.group)

        this.setPrint()
        this.setPaper()
        this.setSlots()
        this.layout()
    }

    // The repeat print, drawn once from the lettering's outlines
    setPrint()
    {
        const canvas = document.createElement('canvas')
        canvas.width = 512
        canvas.height = 256
        const context = canvas.getContext('2d')
        context.fillStyle = '#000000'
        context.fillRect(0, 0, canvas.width, canvas.height)
        context.fillStyle = '#ffffff'

        const draw = (x, y, size) =>
        {
            for(const letter of 'PETA')
            {
                const { advance, shapes } = glyphs.logo[letter]
                context.beginPath()
                for(const contours of shapes)
                {
                    for(const points of contours)
                    {
                        for(let i = 0; i < points.length; i += 2)
                        {
                            const px = x + points[i] * size / 1000
                            const py = y - points[i + 1] * size / 1000
                            i === 0 ? context.moveTo(px, py) : context.lineTo(px, py)
                        }
                        context.closePath()
                    }
                }
                context.fill('evenodd')
                x += advance * size / 1000
            }
        }
        draw(14, 104, 86)
        draw(270, 104, 86)
        draw(- 114, 232, 86)
        draw(142, 232, 86)
        draw(398, 232, 86)

        this.print = new THREE.CanvasTexture(canvas)
        this.print.wrapS = this.print.wrapT = THREE.RepeatWrapping
        this.print.anisotropy = 4
    }

    createPaper(shadow)
    {
        return new THREE.ShaderMaterial({
            vertexShader,
            fragmentShader,
            transparent: true,
            uniforms:
            {
                uPrint: { value: this.print },
                uSize: this.size,
                uCorner: this.corner,
                uLine: this.line,
                uShadow: { value: shadow },
                uPaper: { value: new THREE.Color(this.swatch.sheet) },
                uInk: { value: new THREE.Color(this.swatch.ink) },
                uPrintColour: { value: new THREE.Color(this.swatch.print) },
                uTint: sceneTint
            }
        })
    }

    setPaper()
    {
        this.size = { value: new THREE.Vector2(1, 1) }
        this.corner = { value: 0.3 }
        this.line = { value: 0.05 }
        this.plane = new THREE.PlaneGeometry(1, 1)

        this.paper = new THREE.Mesh(this.plane, this.createPaper(0))
        this.shadow = new THREE.Mesh(this.plane, this.createPaper(1))
        this.paper.position.z = 10
        this.shadow.position.z = 9.9
        this.paper.renderOrder = 2
        this.shadow.renderOrder = 1
        this.group.add(this.paper, this.shadow)
    }

    // Each slot keeps a printed outline that shows once its sticker is gone
    setSlots()
    {
        this.ghostPlane = createArtPlane(ITEM_BOX, this.unit)
        this.slots = this.config.items.map((name) =>
        {
            const map = this.experience.resources.items[name].map
            const ghost = new THREE.Mesh(this.ghostPlane, createStickerMaterial(map, { fill: this.swatch.hole }))
            ghost.renderOrder = 3
            this.group.add(ghost)

            const slot = { name, ghost, sticker: null, x: 0, y: 0, reach: 0, scale: 1, timer: 0, away: false }
            slot.sticker = this.createSticker(slot)
            return slot
        })
    }

    createSticker(slot)
    {
        const sticker = new Sticker(slot.name, art.item(slot.name), { scale: slot.scale })
        sticker.mesh.renderOrder = 4
        sticker.shadow.renderOrder = 4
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
        this.size.value.set(width, height)
        this.corner.value = sheet.corner * pixel
        this.line.value = 4 * pixel
        this.paper.position.set(x, y, 10)
        this.shadow.position.set(x + 0.06, y - 0.1, 9.9)
        this.paper.scale.set(width, height, 1)
        this.shadow.scale.set(width, height, 1)
        this.slide()

        for(let i = 0; i < this.slots.length; i++)
        {
            const slot = this.slots[i]
            slot.x = this.stage.toX(slots[i].x)
            slot.y = this.stage.toY(slots[i].y)
            slot.reach = slots[i].size * pixel * 0.5
            slot.scale = slots[i].size * pixel * this.config.fill / (150 * this.unit)
            slot.ghost.position.set(slot.x, slot.y, 10.1)
            slot.ghost.scale.setScalar(slot.scale)
            if(slot.sticker && !slot.sticker.held)
            {
                slot.sticker.setScale(slot.scale)
                slot.sticker.place(slot.x, slot.y, 10.5, this.getTurn(i))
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
        slot.sticker.group.position.z = 16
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
            sticker.place(slot.x, slot.y, 10.5, this.getTurn(this.slots.indexOf(slot))) // The screen may have turned while it was held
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
        sticker.mesh.renderOrder = 0
        sticker.shadow.renderOrder = 0
        sticker.setParent(this.scene)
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
                sticker.group.position.z = 10.5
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
        const { x, y } = this.size.value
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
                slot.sticker.place(slot.x, slot.y, 10.5, this.getTurn(i))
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
        this.ghostPlane.dispose()
        this.plane.dispose()
        this.paper.material.dispose()
        this.shadow.material.dispose()
        this.print.dispose()
        this.scene.remove(this.group)
    }
}
