import * as THREE from 'three'
import gsap from 'gsap'
import Experience from './Experience.js'

// A flat world needs a flat camera. Stage tells it which slice of the world to show,
// so it only adds the shake
export default class Camera
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene

        // Setup
        this.trauma = { value: 0 }
        this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

        this.setInstance()
    }

    setInstance()
    {
        this.instance = new THREE.OrthographicCamera(- 1, 1, 1, - 1, 0.1, 100)
        this.instance.position.z = 50
        this.scene.add(this.instance)
    }

    // World rectangle to show
    frame(left, right, top, bottom)
    {
        this.instance.left = left
        this.instance.right = right
        this.instance.top = top
        this.instance.bottom = bottom
        this.instance.updateProjectionMatrix()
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
        const amount = this.trauma.value
        this.instance.position.x = amount ? (Math.random() - 0.5) * 2 * amount : 0
        this.instance.position.y = amount ? (Math.random() - 0.5) * 2 * amount : 0
    }

    destroy()
    {
        gsap.killTweensOf(this.trauma)
        this.scene.remove(this.instance)
    }
}
