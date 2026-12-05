import * as THREE from 'three'
import gsap from 'gsap'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import Experience from './Experience.js'

export default class Camera
{
    constructor()
    {
        this.experience = new Experience()
        this.sizes = this.experience.sizes
        this.scene = this.experience.scene
        this.canvas = this.experience.canvas
        this.time = this.experience.time
        this.config = this.experience.config.camera

        this.setInstance()
        this.setControls()
        this.setMoments()
        this.setDebug()
    }

    setInstance()
    {
        this.instance = new THREE.PerspectiveCamera(this.config.fov, this.sizes.width / this.sizes.height, 0.1, 150)
        this.instance.position.fromArray(this.config.position)
        this.scene.add(this.instance)
        this.updateFov()
        this.instance.updateProjectionMatrix()
    }

    // Portrait screens get a taller view so the island still fits across
    updateFov()
    {
        const aspect = this.sizes.width / this.sizes.height
        const halfTan = Math.tan(THREE.MathUtils.degToRad(this.config.fov * 0.5)) / Math.min(1, Math.max(aspect, 0.8))
        this.instance.fov = THREE.MathUtils.radToDeg(Math.atan(halfTan) * 2)
    }

    // Orbit with limits: no pan, gentle zoom, stay above the floor
    setControls()
    {
        this.controls = new OrbitControls(this.instance, this.canvas)
        this.controls.target.fromArray(this.config.target)
        this.controls.enableDamping = true
        this.controls.dampingFactor = 0.08
        this.controls.enablePan = false
        this.controls.zoomSpeed = 0.6
        this.controls.minDistance = this.config.minDistance
        this.controls.maxDistance = this.config.maxDistance
        this.controls.minPolarAngle = Math.PI / 4.2
        this.controls.maxPolarAngle = Math.PI / 2.1
        this.controls.minAzimuthAngle = - Math.PI / 2.3
        this.controls.maxAzimuthAngle = Math.PI / 2.3
        this.controls.update()
    }

    // Dolly and shake are an offset added after the controls, and removed before them
    setMoments()
    {
        this.moments = {
            dolly: 0, // 0 is the orbit distance, 0.3 is 30% closer
            shake: 0,
            offset: new THREE.Vector3(),
            reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        }
    }

    setDebug()
    {
        const debug = this.experience.debug
        if(!debug.active)
        {
            return
        }

        this.debugFolder = debug.ui.addFolder('Camera')
        this.debugFolder.add(this.moments, 'reducedMotion')
        this.debugFolder.add({ dollyIn: () => this.dollyIn() }, 'dollyIn')
        this.debugFolder.add({ shake: () => this.shake(0.3) }, 'shake')
        this.debugFolder.add({ release: () => this.release() }, 'release').name('resetView')
    }

    // Lean in a little, then settle back
    dollyIn(amount = 0.22, hold = 1.6)
    {
        if(this.moments.reducedMotion)
        {
            return
        }

        gsap.killTweensOf(this.moments, 'dolly')
        gsap.timeline()
            .to(this.moments, { dolly: amount, duration: 0.9, ease: 'power2.out' })
            .to(this.moments, { dolly: 0, duration: 1.4, ease: 'power2.inOut' }, `+=${hold}`)
    }

    shake(strength = 0.25)
    {
        if(this.moments.reducedMotion)
        {
            return
        }

        gsap.killTweensOf(this.moments, 'shake')
        gsap.fromTo(this.moments, { shake: strength }, { shake: 0, duration: 0.45, ease: 'power2.out' })
    }

    // Glide to a framing with the controls off, e.g. the mini-game view
    moveTo(position, target, duration = 1.2)
    {
        this.releaseCall?.kill()
        this.controls.enabled = false
        gsap.to(this.instance.position, { x: position.x, y: position.y, z: position.z, duration, ease: 'power2.inOut', overwrite: true })
        gsap.to(this.controls.target, { x: target.x, y: target.y, z: target.z, duration, ease: 'power2.inOut', overwrite: true })
    }

    // Back to the orbit framing and the controls
    release(duration = 1.2)
    {
        const position = new THREE.Vector3().fromArray(this.config.position)
        const target = new THREE.Vector3().fromArray(this.config.target)
        this.moveTo(position, target, duration)
        this.releaseCall = gsap.delayedCall(duration, () =>
        {
            this.releaseCall = null
            this.controls.enabled = true
        })
    }

    resize()
    {
        this.instance.aspect = this.sizes.width / this.sizes.height
        this.updateFov()
        this.instance.updateProjectionMatrix()
    }

    update()
    {
        const moments = this.moments

        // Let the controls see the plain orbit position
        this.instance.position.sub(moments.offset)
        this.controls.update()

        // Dolly toward the target, plus a little random shake
        moments.offset.subVectors(this.controls.target, this.instance.position).multiplyScalar(moments.dolly)
        if(moments.shake > 0)
        {
            moments.offset.x += (Math.random() - 0.5) * moments.shake
            moments.offset.y += (Math.random() - 0.5) * moments.shake
            moments.offset.z += (Math.random() - 0.5) * moments.shake
        }
        this.instance.position.add(moments.offset)
    }

    destroy()
    {
        this.releaseCall?.kill()
        this.controls.dispose()
    }
}
