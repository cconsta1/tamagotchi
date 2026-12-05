import * as THREE from 'three'
import Experience from '../Experience.js'
import EventEmitter from './EventEmitter.js'

// Mouse and touch in one: normalized coordinates, raycasting, click versus drag
export default class Pointer extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.canvas = this.experience.canvas
        this.sizes = this.experience.sizes
        this.camera = this.experience.camera
        this.time = this.experience.time
        this.config = this.experience.config.pointer

        // Setup
        this.coordinates = new THREE.Vector2(9, 9) // Off screen until the first move
        this.screen = new THREE.Vector2()
        this.downScreen = new THREE.Vector2()
        this.raycaster = new THREE.Raycaster()
        this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
        this.isDown = false
        this.hasMoved = false
        this.lastMoveTime = - Infinity
        this.hits = []

        this.setEvents()
    }

    setEvents()
    {
        // Capture runs before OrbitControls, so a grab can turn the controls off first
        this.onPointerDown = (event) =>
        {
            this.setFromEvent(event)
            this.isDown = true
            this.hasMoved = false
            this.downScreen.copy(this.screen)
            this.trigger('down')
        }

        this.onPointerMove = (event) =>
        {
            this.setFromEvent(event)
            this.lastMoveTime = this.time.elapsed

            if(this.isDown && this.screen.distanceTo(this.downScreen) > this.config.clickMaxMove)
            {
                this.hasMoved = true
            }
            this.trigger('move')
        }

        this.onPointerUp = (event) =>
        {
            if(!this.isDown)
            {
                return
            }

            this.setFromEvent(event)
            this.isDown = false
            this.trigger('up')

            // A press that barely moved is a click
            if(!this.hasMoved)
            {
                this.trigger('click')
            }
        }

        this.onPointerLeave = () =>
        {
            this.coordinates.set(9, 9)
            this.trigger('move')
        }

        this.canvas.addEventListener('pointerdown', this.onPointerDown, { capture: true })
        window.addEventListener('pointermove', this.onPointerMove)
        window.addEventListener('pointerup', this.onPointerUp)
        window.addEventListener('pointercancel', this.onPointerUp)
        this.canvas.addEventListener('pointerleave', this.onPointerLeave)
    }

    setFromEvent(event)
    {
        this.screen.set(event.clientX, event.clientY)
        this.coordinates.x = (event.clientX / this.sizes.width) * 2 - 1
        this.coordinates.y = - (event.clientY / this.sizes.height) * 2 + 1
    }

    // Seconds since the pointer last moved
    getIdleTime()
    {
        return (this.time.elapsed - this.lastMoveTime) * 0.001
    }

    isOnScreen()
    {
        return Math.abs(this.coordinates.x) <= 1 && Math.abs(this.coordinates.y) <= 1
    }

    // Closest hit among objects, or null. Reuses one array, no allocation per call
    raycast(objects)
    {
        if(!this.isOnScreen())
        {
            return null
        }

        this.raycaster.setFromCamera(this.coordinates, this.camera.instance)
        this.hits.length = 0
        this.raycaster.intersectObjects(objects, true, this.hits)

        return this.hits.length ? this.hits[0] : null
    }

    // Where the pointer ray meets a horizontal plane, written into target
    getGroundPoint(target, height = 0)
    {
        this.raycaster.setFromCamera(this.coordinates, this.camera.instance)
        this.groundPlane.constant = - height

        return this.raycaster.ray.intersectPlane(this.groundPlane, target)
    }

    destroy()
    {
        this.canvas.removeEventListener('pointerdown', this.onPointerDown, { capture: true })
        window.removeEventListener('pointermove', this.onPointerMove)
        window.removeEventListener('pointerup', this.onPointerUp)
        window.removeEventListener('pointercancel', this.onPointerUp)
        this.canvas.removeEventListener('pointerleave', this.onPointerLeave)
    }
}
