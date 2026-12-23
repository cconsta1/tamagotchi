import * as THREE from 'three'
import gsap from 'gsap'
import Experience from './Experience.js'

// A window onto a toy box. The eye can move, but the lens shifts to match, so the plane
// the game is played on (z = 0) always lines up with the page. Everything in front of it
// or behind it slides: real depth, and a finger still lands exactly where it points
export default class Camera
{
    constructor()
    {
        this.experience = new Experience()
        this.config = this.experience.config.camera
        this.time = this.experience.time
        this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

        // Setup
        this.trauma = { value: 0 }
        this.rect = { left: - 1, right: 1, top: 1, bottom: - 1 }
        this.eye = new THREE.Vector2(0, this.config.height)
        this.rest = this.eye.clone() // Where scenery is laid out from
        this.orbit = new THREE.Vector2() // Where a drag has pushed the eye
        this.orbitIdle = 0
        this.glance = new THREE.Vector2() // A small sway toward the mouse

        this.instance = this.createInstance()
        this.front = this.createInstance() // The hand and the sheet, never sways
        this.front.position.set(0, this.config.height, this.config.distance)
    }

    createInstance()
    {
        const camera = new THREE.PerspectiveCamera()
        camera.position.set(0, this.config.height, this.config.distance)
        return camera
    }

    // World rectangle to show, measured at z = 0
    frame(left, right, top, bottom)
    {
        this.rect.left = left
        this.rect.right = right
        this.rect.top = top
        this.rect.bottom = bottom
        this.project(this.instance)
        this.project(this.front)
    }

    // An off-centre frustum whose cut at z = 0 is exactly the rectangle
    project(camera)
    {
        const { near, far, distance } = this.config
        const { x, y } = camera.position
        const ratio = near / distance
        camera.projectionMatrix.makePerspective(
            (this.rect.left - x) * ratio,
            (this.rect.right - x) * ratio,
            (this.rect.top - y) * ratio,
            (this.rect.bottom - y) * ratio,
            near,
            far
        )
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    }

    // The point at depth z that shows up where (x, y) is on the page
    reach(x, y, z, target, eye = this.eye)
    {
        const ratio = (this.config.distance - z) / this.config.distance
        target.x = eye.x + (x - eye.x) * ratio
        target.y = eye.y + (y - eye.y) * ratio
        return target
    }

    // Dragging empty space looks around the planet
    look(x, y)
    {
        const { orbit } = this.config
        this.orbit.x = THREE.MathUtils.clamp(this.orbit.x + x, - orbit[0], orbit[0])
        this.orbit.y = THREE.MathUtils.clamp(this.orbit.y + y, - orbit[1], orbit[1])
        this.orbitIdle = this.config.orbitHold
    }

    shake(strength = 0.1)
    {
        if(this.reducedMotion)
        {
            return
        }

        gsap.killTweensOf(this.trauma)
        this.trauma.value = strength
        gsap.to(this.trauma, { value: 0, duration: 0.4, ease: 'power2.out' })
    }

    update()
    {
        const delta = this.time.delta * 0.001
        const { sway, height, distance } = this.config

        // Drift back to the middle once nobody is looking around
        this.orbitIdle = Math.max(0, this.orbitIdle - delta)
        if(this.orbitIdle === 0)
        {
            this.orbit.multiplyScalar(Math.exp(- delta * 1.2))
        }

        const { screen, isInside, isTouch } = this.experience.pointer
        const { width, height: tall } = this.experience.sizes
        const follow = isInside && !isTouch && !this.reducedMotion
        this.glance.x = follow ? (screen.x / width - 0.5) * sway : this.reducedMotion ? 0 : Math.sin(this.time.elapsed * 0.0004) * sway * 0.35
        this.glance.y = follow ? (0.5 - screen.y / tall) * sway * 0.6 : 0

        const blend = 1 - Math.exp(- delta * 5)
        this.eye.x += (this.orbit.x + this.glance.x - this.eye.x) * blend
        this.eye.y += (height + this.orbit.y + this.glance.y - this.eye.y) * blend

        this.instance.position.set(this.eye.x, this.eye.y, distance)
        this.project(this.instance)

        // Shaking after the projection moves the whole picture, not just the depth
        const amount = this.trauma.value
        if(amount)
        {
            this.instance.position.x += (Math.random() - 0.5) * 2 * amount
            this.instance.position.y += (Math.random() - 0.5) * 2 * amount
        }
    }

    destroy()
    {
        gsap.killTweensOf(this.trauma)
    }
}
