import * as THREE from 'three'
import gsap from 'gsap'
import Experience from '../../Experience.js'
import EventEmitter from '../../Utils/EventEmitter.js'

// A glowing battery cell snack: falls onto the island, can be dragged, gets eaten
export default class Food extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.scene = this.experience.scene
        this.time = this.experience.time
        this.config = this.experience.config.food
        this.palette = this.experience.config.palette.food
        this.environment = this.experience.world.environment
        this.outline = this.experience.world.outline

        // Setup
        this.state = 'none' // none, falling, ground, dragging, eaten
        this.groundY = 0.45

        this.setMesh()
    }

    // Built from primitives: body, cap and a glowing band
    setMesh()
    {
        this.group = new THREE.Group()
        this.group.visible = false
        this.scene.add(this.group)

        // Wobble and spin happen on an inner pivot so dragging stays simple
        this.pivot = new THREE.Group()
        this.group.add(this.pivot)

        const body = new THREE.Mesh(
            new THREE.CylinderGeometry(0.28, 0.28, 0.7, 20),
            this.environment.createToonMaterial({ color: this.palette.body })
        )
        const cap = new THREE.Mesh(
            new THREE.CylinderGeometry(0.12, 0.12, 0.14, 14),
            this.environment.createToonMaterial({ color: this.palette.cap })
        )
        cap.position.y = 0.42

        // Bright enough to bloom
        this.glowMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(this.palette.glow).multiplyScalar(this.experience.config.render.glow) })
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.12, 20), this.glowMaterial)

        for(const mesh of [body, cap, band])
        {
            mesh.castShadow = true
            this.pivot.add(mesh)
        }
        this.outline.add(this.pivot)

        // Fatter invisible hitbox, easier to grab on a phone
        this.hitbox = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), new THREE.MeshBasicMaterial({ visible: false }))
        this.group.add(this.hitbox)
        this.hitboxList = [this.hitbox]
    }

    isAvailable()
    {
        return this.state === 'ground' || this.state === 'falling' || this.state === 'dragging'
    }

    // Fall from the sky with a bounce
    drop(position)
    {
        gsap.killTweensOf(this.group.position)
        gsap.killTweensOf(this.group.scale)

        this.state = 'falling'
        this.group.visible = true
        this.group.scale.setScalar(1)
        this.group.position.set(position.x, this.config.dropHeight, position.z)

        gsap.to(this.group.position, {
            y: this.groundY,
            duration: 0.9,
            ease: 'bounce.out',
            onComplete: () =>
            {
                this.state = 'ground'
                this.trigger('landed')
            }
        })
    }

    startDrag()
    {
        gsap.killTweensOf(this.group.position)
        this.state = 'dragging'
    }

    // Follow the pointer, hovering above the grass
    dragTo(point)
    {
        this.group.position.set(point.x, this.config.hoverHeight, point.z)
    }

    // Let go: settle back on the ground
    release()
    {
        this.state = 'falling'
        gsap.to(this.group.position, {
            y: this.groundY,
            duration: 0.5,
            ease: 'bounce.out',
            onComplete: () =>
            {
                this.state = 'ground'
                this.trigger('landed')
            }
        })
    }

    // Shrink away
    consume()
    {
        this.state = 'eaten'
        gsap.killTweensOf(this.group.position)
        gsap.to(this.group.scale, {
            x: 0,
            y: 0,
            z: 0,
            duration: 0.3,
            ease: 'back.in(2)',
            onComplete: () =>
            {
                this.group.visible = false
                this.state = 'none'
            }
        })
    }

    clear()
    {
        gsap.killTweensOf(this.group.position)
        gsap.killTweensOf(this.group.scale)
        this.group.visible = false
        this.state = 'none'
    }

    setHovered(hovered)
    {
        gsap.to(this.pivot.scale, { x: hovered ? 1.15 : 1, y: hovered ? 0.9 : 1, z: hovered ? 1.15 : 1, duration: 0.2, overwrite: true })
    }

    update()
    {
        if(!this.group.visible)
        {
            return
        }

        // Idle spin and bob
        const elapsed = this.time.elapsed * 0.001
        this.pivot.rotation.y = elapsed * 1.5
        this.pivot.rotation.z = Math.sin(elapsed * 3) * 0.12
        this.pivot.position.y = this.state === 'ground' ? Math.sin(elapsed * 4) * 0.06 : 0
    }
}
