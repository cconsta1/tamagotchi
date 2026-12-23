import * as THREE from 'three'
import Experience from '../Experience.js'
import EventEmitter from './EventEmitter.js'

// One finger or the mouse, in screen pixels: position, speed, tap versus drag
export default class Pointer extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.canvas = this.experience.canvas
        this.time = this.experience.time
        this.config = this.experience.config.pointer

        // Setup
        this.screen = new THREE.Vector2(- 999, - 999)
        this.downScreen = new THREE.Vector2()
        this.previous = new THREE.Vector2()
        this.velocity = new THREE.Vector2() // Pixels per second, smoothed
        this.id = null
        this.isDown = false
        this.isTouch = false
        this.isInside = false
        this.hasMoved = false
        this.lastMoveTime = - Infinity

        this.setEvents()
    }

    setEvents()
    {
        this.onPointerDown = (event) =>
        {
            // The first finger wins, others are ignored until it lifts
            if(this.isDown || event.button > 0)
            {
                return
            }

            this.id = event.pointerId
            this.isTouch = event.pointerType !== 'mouse'
            this.isDown = true
            this.isInside = true
            this.hasMoved = false
            this.setFromEvent(event)
            this.downScreen.copy(this.screen)
            this.previous.copy(this.screen)
            this.velocity.set(0, 0)

            // Keep the drag even when it slides over the buttons or off the window.
            // Synthetic events have no live pointer to capture
            if(event.isTrusted)
            {
                this.canvas.setPointerCapture(event.pointerId)
            }
            this.trigger('down')
        }

        this.onPointerMove = (event) =>
        {
            if(this.isDown ? event.pointerId !== this.id : event.pointerType !== 'mouse')
            {
                return
            }

            this.setFromEvent(event)
            this.isInside = true
            this.lastMoveTime = this.time.elapsed
            if(this.isDown && this.screen.distanceTo(this.downScreen) > this.config.clickMaxMove)
            {
                this.hasMoved = true
            }
            this.trigger('move')
        }

        this.onPointerUp = (event) =>
        {
            if(!this.isDown || event.pointerId !== this.id)
            {
                return
            }

            // A cancelled touch reports 0, 0: keep the last good position
            const cancelled = event.type === 'pointercancel'
            if(!cancelled)
            {
                this.setFromEvent(event)
            }
            this.isDown = false
            this.id = null
            this.trigger('up', [!this.hasMoved && !cancelled])

            if(this.isTouch)
            {
                this.isInside = false
            }
        }

        this.onPointerLeave = () =>
        {
            this.isInside = this.isDown
            this.trigger('move')
        }

        // A long press must not open a menu in the middle of a peel
        this.onContextMenu = (event) =>
        {
            event.preventDefault()
        }

        this.canvas.addEventListener('pointerdown', this.onPointerDown)
        this.canvas.addEventListener('pointerleave', this.onPointerLeave)
        this.canvas.addEventListener('contextmenu', this.onContextMenu)
        window.addEventListener('pointermove', this.onPointerMove)
        window.addEventListener('pointerup', this.onPointerUp)
        window.addEventListener('pointercancel', this.onPointerUp)
    }

    setFromEvent(event)
    {
        this.screen.set(event.clientX, event.clientY)
    }

    // Speed over the last few frames, so a flick counts and a pause before letting go does not
    update(delta)
    {
        if(!this.isDown || delta <= 0)
        {
            return
        }

        const blend = 1 - Math.exp(- delta * 22)
        this.velocity.x += ((this.screen.x - this.previous.x) / delta - this.velocity.x) * blend
        this.velocity.y += ((this.screen.y - this.previous.y) / delta - this.velocity.y) * blend
        this.previous.copy(this.screen)
    }

    // Seconds since the pointer last moved
    getIdleTime()
    {
        return (this.time.elapsed - this.lastMoveTime) * 0.001
    }

    destroy()
    {
        this.canvas.removeEventListener('pointerdown', this.onPointerDown)
        this.canvas.removeEventListener('pointerleave', this.onPointerLeave)
        this.canvas.removeEventListener('contextmenu', this.onContextMenu)
        window.removeEventListener('pointermove', this.onPointerMove)
        window.removeEventListener('pointerup', this.onPointerUp)
        window.removeEventListener('pointercancel', this.onPointerUp)
    }
}
