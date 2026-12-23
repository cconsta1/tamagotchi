import * as THREE from 'three'
import gsap from 'gsap'
import Experience from '../../Experience.js'
import EventEmitter from '../../Utils/EventEmitter.js'
import { art, ARM_BOX, FACE_BOX, FOOT_BOX, PET_BOX } from '../../Art/Art.js'
import { createArtPlane, createShadowMaterial, createStickerMaterial } from '../Sticker.js'

const FEET = 133 // Art units from the pet's middle down to its soles
const { lerp, clamp } = THREE.MathUtils

// The pet: a paper puppet. Body, hat, face, arms and feet are separate stickers that
// share one white border, so it can waddle, hop, dangle and still read as one cut-out
export default class Pet extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.scene = this.experience.scene
        this.stage = this.experience.world.stage
        this.resources = this.experience.resources
        this.config = this.experience.config.pet
        this.unit = this.experience.config.stage.artUnit

        // Setup
        this.look = { body: 'none', top: 'none' }
        this.textures = []
        this.x = 0
        this.y = 0 // Above the grass
        this.velocityX = 0
        this.velocityY = 0
        this.activity = 'hidden' // hidden, idle, walk, air, held, sleep, dead
        this.purpose = null
        this.goal = 0
        this.phase = 0
        this.idleTimer = 2
        this.blinkTimer = 2
        this.faceTimer = 0
        this.forcedFace = 'happy'
        this.currentFace = ''
        this.sad = false
        this.talkTimer = 0
        this.autonomous = false
        this.locked = false
        this.growth = { value: 0 } // Stage scale, tweened
        this.squash = { value: 0 }
        this.flash = { value: 0 }
        this.stand = { value: 1 } // 0 when it has come unstuck and lies flat
        this.watch = new THREE.Vector2()
        this.gaze = new THREE.Vector2()
        this.arms = { left: 0, right: 0, wave: 0 }
        this.changing = 0
        this.destroyed = false

        this.setParts()
    }

    /**
     * Building
     */
    setParts()
    {
        this.group = new THREE.Group()
        this.puppet = new THREE.Group() // Origin at the soles, squash and lean happen here
        this.puppet.scale.setScalar(1)
        this.group.add(this.puppet)
        this.group.visible = false
        this.scene.add(this.group)

        this.planes = {
            body: createArtPlane(PET_BOX, this.unit),
            arm: createArtPlane(ARM_BOX, this.unit),
            foot: createArtPlane(FOOT_BOX, this.unit),
            face: createArtPlane(FACE_BOX, this.unit)
        }

        const y = (value) => (FEET - value) * this.unit
        const x = (value) => value * this.unit
        this.parts = {
            footLeft: this.createPart('foot', x(- 38), y(100), 0),
            footRight: this.createPart('foot', x(38), y(100), 0),
            armLeft: this.createPart('arm', x(- 80), y(16), 0.02),
            armRight: this.createPart('arm', x(80), y(16), 0.02, true),
            body: this.createPart('body', 0, y(0), 0.1),
            top: this.createPart('body', 0, y(0), 0.12)
        }

        this.face = new THREE.Mesh(this.planes.face, createStickerMaterial(null))
        this.face.position.set(0, y(0), 0.14)
        this.puppet.add(this.face)
        this.materials = [this.face.material]
        for(const name in this.parts)
        {
            this.materials.push(this.parts[name].material)
        }
    }

    // Every part has its drawing, a white border behind the whole pet, and a shadow
    createPart(kind, x, y, z, flipped = false)
    {
        const pivot = new THREE.Group()
        pivot.position.set(x, y, 0)
        pivot.scale.x = flipped ? - 1 : 1

        const material = createStickerMaterial(null)
        const halo = createStickerMaterial(null)
        const shade = createShadowMaterial(null)
        const drawing = new THREE.Mesh(this.planes[kind], material)
        const border = new THREE.Mesh(this.planes[kind], halo)
        const shadow = new THREE.Mesh(this.planes[kind], shade)
        drawing.position.z = z
        border.position.z = - 0.1
        shadow.position.z = - 0.2
        pivot.add(drawing, border, shadow)
        this.puppet.add(pivot)
        return { pivot, material, halo, shade }
    }

    // Draw a new look, then swap every part at once so nothing pops in half-dressed
    async setLook(body, top)
    {
        const change = ++this.changing
        const pieces = await Promise.all([
            this.resources.draw(art.body(body), 1024, true),
            this.resources.draw(art.top(top), 1024, true),
            this.resources.draw(art.arm(body), 256, true),
            this.resources.draw(art.foot(body), 256, true)
        ])

        // Torn down or changed again while drawing
        if(this.destroyed || change !== this.changing)
        {
            pieces.forEach((piece) => this.resources.disposeItem(piece))
            return
        }

        this.textures.forEach((piece) => this.resources.disposeItem(piece))
        this.textures = pieces
        this.look.body = body
        this.look.top = top

        const [bodyPiece, topPiece, armPiece, footPiece] = pieces
        this.dress(this.parts.body, bodyPiece)
        this.dress(this.parts.top, topPiece)
        this.dress(this.parts.armLeft, armPiece)
        this.dress(this.parts.armRight, armPiece)
        this.dress(this.parts.footLeft, footPiece)
        this.dress(this.parts.footRight, footPiece)
    }

    dress(part, piece)
    {
        part.material.uniforms.uMap.value = piece.map
        part.halo.uniforms.uMap.value = piece.halo
        part.shade.uniforms.uMap.value = piece.halo
    }

    /**
     * Where it is
     */
    get size()
    {
        return this.growth.value
    }

    // Middle of the body, in the world
    get middleY()
    {
        return this.group.position.y + FEET * this.unit * this.size
    }

    get headY()
    {
        return this.group.position.y + 235 * this.unit * this.size
    }

    get radius()
    {
        return 100 * this.unit * this.size
    }

    isNear(x, y, reach = this.config.reach)
    {
        return this.activity !== 'hidden' && Math.hypot(x - this.x, y - this.middleY) < reach * Math.max(this.size, 0.85)
    }

    /**
     * Hand
     */
    pick(x, y)
    {
        if(this.activity === 'hidden' || this.locked)
        {
            return null
        }
        const width = 118 * this.unit * this.size
        const height = 150 * this.unit * this.size
        return Math.abs(x - this.x) < width && Math.abs(y - this.middleY - 10 * this.unit) < height ? this : null
    }

    drag(item, x, y, isTouch, delta)
    {
        if(this.activity === 'sleep' || this.activity === 'dead')
        {
            this.trigger('rub', [Math.hypot(x - this.watch.x, y - this.watch.y)])
            return
        }

        if(this.activity !== 'held')
        {
            this.activity = 'held'
            this.purpose = null
            this.trigger('lift')
        }

        const blend = 1 - Math.exp(- delta * 16)
        const targetY = y - 190 * this.unit * this.size - this.stage.groundAt(this.x)
        const moveX = (clamp(x, this.stage.play.left + 0.8, this.stage.play.right - 0.8) - this.x) * blend
        this.velocityX += (moveX / Math.max(delta, 0.001) - this.velocityX) * 0.25
        this.x += moveX
        this.y += (Math.max(0, targetY) - this.y) * blend
    }

    release(item, x, y, velocityX, velocityY)
    {
        if(this.activity === 'held')
        {
            this.activity = 'air'
            this.velocityX = clamp(velocityX * 0.5, - 7, 7)
            this.velocityY = clamp(velocityY * 0.5, - 6, 9)
            this.trigger('letGo')
        }
    }

    tap(item, x, y)
    {
        this.trigger('poke', [x, y])
    }

    /**
     * Doing things
     */
    show(scale)
    {
        this.group.visible = true
        this.activity = 'idle'
        this.x = 0
        this.y = 0
        gsap.killTweensOf(this.growth)
        gsap.fromTo(this.growth, { value: 0.001 }, { value: scale, duration: 0.7, ease: 'back.out(2.2)' })
    }

    setSize(scale)
    {
        gsap.killTweensOf(this.growth)
        gsap.to(this.growth, { value: scale, duration: 0.8, ease: 'elastic.out(1, 0.5)' })
    }

    hop(speed = 5, velocityX = 0)
    {
        if(this.activity === 'held' || this.activity === 'hidden' || this.activity === 'dead')
        {
            return
        }
        this.activity = 'air'
        this.velocityY = speed
        this.velocityX = velocityX
        this.y = Math.max(this.y, 0.01)
    }

    goTo(x, purpose)
    {
        if(this.activity === 'held' || this.activity === 'sleep' || this.activity === 'dead')
        {
            return
        }
        const range = this.stage.getWalkRange()
        this.goal = clamp(x, - range, range)
        this.purpose = purpose
        if(this.activity !== 'air')
        {
            this.activity = 'walk'
        }
    }

    stop()
    {
        this.purpose = null
        if(this.activity === 'walk')
        {
            this.activity = 'idle'
        }
    }

    squish(amount = 1)
    {
        gsap.killTweensOf(this.squash)
        gsap.fromTo(this.squash, { value: amount * 0.3 }, { value: 0, duration: 0.8, ease: 'elastic.out(1.1, 0.35)' })
    }

    blaze(duration = 0.5)
    {
        gsap.killTweensOf(this.flash)
        gsap.fromTo(this.flash, { value: 1 }, { value: 0, duration, ease: 'power2.in' })
    }

    setFace(name, seconds)
    {
        this.forcedFace = name
        this.faceTimer = seconds
    }

    say(seconds = 0.5)
    {
        this.talkTimer = seconds
    }

    cheer(seconds = 0.9)
    {
        this.arms.wave = seconds
        this.setFace('joy', seconds)
    }

    sleep()
    {
        this.activity = 'sleep'
        this.purpose = null
        this.y = 0
        this.faceTimer = 0
        this.squish(0.6)
    }

    wake()
    {
        if(this.activity === 'sleep')
        {
            this.activity = 'idle'
            this.squish(0.8)
        }
    }

    // The glue gives out: it tips over and the colour drains
    unstick()
    {
        this.activity = 'dead'
        this.purpose = null
        this.y = 0
        gsap.killTweensOf(this.stand)
        gsap.to(this.stand, { value: 0, duration: 0.9, ease: 'bounce.out' })
    }

    // Each rub presses it back a little, amount 0 to 1
    press(amount)
    {
        gsap.killTweensOf(this.stand)
        gsap.to(this.stand, { value: amount, duration: 0.3, ease: 'back.out(2)' })
        this.squish(0.5)
        if(amount >= 1)
        {
            this.activity = 'idle'
        }
    }

    layout()
    {
        const range = this.stage.getWalkRange()
        this.x = clamp(this.x, - range, range)
        this.goal = clamp(this.goal, - range, range)
    }

    /**
     * Frame
     */
    update(delta)
    {
        if(this.activity === 'hidden')
        {
            return
        }

        this.updateMove(delta)
        this.updateFace(delta)
        this.updatePose(delta)
    }

    updateMove(delta)
    {
        if(this.activity === 'idle' && this.autonomous)
        {
            this.idleTimer -= delta
            if(this.idleTimer <= 0)
            {
                const [min, max] = this.config.idleTime
                this.idleTimer = min + Math.random() * (max - min)
                this.goTo((Math.random() * 2 - 1) * this.stage.getWalkRange(), 'wander')
            }
        }
        else if(this.activity === 'walk')
        {
            const distance = this.goal - this.x
            const speed = this.config.walkSpeed * (this.purpose === 'wander' ? 0.8 : 1.6)
            const step = Math.min(Math.abs(distance), speed * delta)
            this.velocityX = Math.sign(distance) * speed
            this.x += Math.sign(distance) * step
            this.phase += delta * this.config.stepRate * (this.purpose === 'wander' ? 1 : 1.5)
            if(Math.abs(distance) < 0.05)
            {
                const purpose = this.purpose
                this.activity = 'idle'
                this.purpose = null
                this.trigger('arrive', [purpose])
            }
        }
        else if(this.activity === 'air')
        {
            this.velocityY -= 16 * delta
            this.y += this.velocityY * delta
            const range = this.stage.getWalkRange()
            this.x = clamp(this.x + this.velocityX * delta, - range, range)
            if(this.y <= 0)
            {
                const speed = - this.velocityY
                this.y = 0
                this.velocityX = 0
                this.velocityY = 0
                this.activity = this.purpose ? 'walk' : 'idle'
                this.squish(Math.min(1.4, speed * 0.14))
                this.trigger('land', [speed])
            }
        }
    }

    updateFace(delta)
    {
        this.faceTimer = Math.max(0, this.faceTimer - delta)
        this.talkTimer = Math.max(0, this.talkTimer - delta)
        this.blinkTimer -= delta
        if(this.blinkTimer < - 0.12)
        {
            const [min, max] = this.config.blinkTime
            this.blinkTimer = min + Math.random() * (max - min)
        }

        let face = 'happy'
        if(this.activity === 'dead')
        {
            face = 'flat'
        }
        else if(this.activity === 'held')
        {
            face = 'wow'
        }
        else if(this.faceTimer > 0)
        {
            face = this.forcedFace
        }
        else if(this.activity === 'sleep')
        {
            face = 'sleep'
        }
        else if(this.talkTimer > 0 && Math.sin(this.talkTimer * 38) > 0)
        {
            face = 'talk'
        }
        else if(this.sad)
        {
            face = 'sad'
        }
        else if(this.blinkTimer < 0)
        {
            face = 'blink'
        }

        if(face !== this.currentFace)
        {
            this.currentFace = face
            this.face.material.uniforms.uMap.value = this.resources.items[`face-${face}`].map
        }

        // Eyes slide toward whatever it is watching
        const reach = this.config.look * this.unit
        const dx = this.watch.x - this.x
        const dy = this.watch.y - this.middleY
        const distance = Math.hypot(dx, dy) || 1
        const pull = this.activity === 'sleep' || this.activity === 'dead' ? 0 : Math.min(1, distance / 2.5)
        const blend = 1 - Math.exp(- delta * 7)
        this.gaze.x += (dx / distance * pull * reach - this.gaze.x) * blend
        this.gaze.y += (dy / distance * pull * reach * 0.8 - this.gaze.y) * blend
    }

    updatePose(delta)
    {
        const time = this.experience.time.elapsed * 0.001
        const { activity, parts, puppet } = this
        const walking = activity === 'walk'
        const held = activity === 'held'
        const step = Math.sin(this.phase)

        const hop = walking ? Math.abs(step) * 0.16 : 0
        this.group.position.set(this.x, this.stage.groundAt(this.x) + 0.05 + this.y + hop, 0)

        // Breathe, squash, stretch in the air
        const breath = Math.sin(time * (activity === 'sleep' ? 1.6 : 2.6)) * (activity === 'sleep' ? 0.035 : 0.014)
        const stretch = activity === 'air' ? clamp(Math.abs(this.velocityY) * 0.012, 0, 0.12) : held ? 0.06 : 0
        const slump = activity === 'sleep' ? 0.1 : 0
        const flat = this.squash.value + slump - breath - stretch
        const size = Math.max(this.growth.value, 0.0001)
        puppet.scale.set(size * (1 + flat * 0.8), size * Math.max(0.2, 1 - flat), 1)

        const lean = walking
            ? step * 0.1 - Math.sign(this.velocityX) * 0.05
            : held || activity === 'air' ? clamp(- this.velocityX * 0.05, - 0.45, 0.45) : Math.sin(time * 1.3) * 0.015
        const fallen = 1 - this.stand.value
        const target = lean + fallen * (this.x > 0 ? 1.35 : - 1.35)
        puppet.rotation.z = lerp(puppet.rotation.z, target, 1 - Math.exp(- delta * 14))
        puppet.position.y = fallen * 0.75 * size

        // Arms: down at rest, up when carried or cheering
        this.arms.wave = Math.max(0, this.arms.wave - delta)
        let left = 0.55 + Math.sin(time * 2.6) * 0.05
        let right = left
        if(this.arms.wave > 0)
        {
            left = - 0.75 + Math.sin(time * 18) * 0.35
            right = - 0.75 - Math.sin(time * 18) * 0.35
        }
        else if(held || activity === 'air')
        {
            left = - 0.9 + Math.sin(time * 22) * 0.22
            right = - 0.9 + Math.cos(time * 22) * 0.22
        }
        else if(walking)
        {
            left = 0.25 + step * 0.45
            right = 0.25 - step * 0.45
        }
        const swing = 1 - Math.exp(- delta * 18)
        this.arms.left += (left - this.arms.left) * swing
        this.arms.right += (right - this.arms.right) * swing
        parts.armLeft.pivot.rotation.z = this.arms.left
        parts.armRight.pivot.rotation.z = - this.arms.right

        const kick = held ? Math.sin(time * 16) * 0.35 : walking ? step * 0.3 : 0
        parts.footLeft.pivot.rotation.z = kick
        parts.footRight.pivot.rotation.z = held ? - kick : kick

        this.face.position.x = this.gaze.x
        this.face.position.y = FEET * this.unit + this.gaze.y
        parts.top.pivot.rotation.z = - lean * 0.35

        const grey = fallen * 0.85
        for(let i = 0; i < this.materials.length; i++)
        {
            this.materials[i].uniforms.uFlash.value = this.flash.value
            this.materials[i].uniforms.uGrey.value = grey
        }
    }

    destroy()
    {
        this.destroyed = true
        gsap.killTweensOf([this.growth, this.squash, this.flash, this.stand])
        this.textures.forEach((piece) => this.resources.disposeItem(piece))
        for(const name in this.parts)
        {
            const { material, halo, shade } = this.parts[name]
            material.dispose()
            halo.dispose()
            shade.dispose()
        }
        this.face.material.dispose()
        for(const name in this.planes)
        {
            this.planes[name].dispose()
        }
        this.scene.remove(this.group)
    }
}
