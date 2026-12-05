import * as THREE from 'three'
import Experience from '../Experience.js'
import EventEmitter from '../Utils/EventEmitter.js'

export default class GiftBox extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.scene = this.experience.scene
        this.resources = this.experience.resources
        this.sound = this.experience.sound
        this.debug = this.experience.debug
        this.config = this.experience.config

        // Setup
        this.resource = this.resources.items.giftBoxModel
        this.state = 'idle' // idle, waiting, opening, open
        this.timer = 0

        // Debug
        if(this.debug.active)
        {
            this.debugFolder = this.debug.ui.addFolder('Gift box')
            this.debugFolder.add({ hatch: () => this.hatch() }, 'hatch')
        }

        this.setModel()
        this.setAnimation()
    }

    setModel()
    {
        this.model = this.resource.scene
        this.model.scale.setScalar(0.52)
        this.scene.add(this.model)

        // Pastel tint and shadows
        let index = 0
        const palette = this.config.palette.giftBox
        this.model.traverse((child) =>
        {
            if(child.isMesh)
            {
                const swatch = new THREE.Color(palette[index % palette.length])
                const material = child.material.clone()
                material.color.lerp(swatch, 0.75)
                material.metalness = Math.min(0.24, material.metalness + 0.1)
                material.roughness = THREE.MathUtils.clamp(material.roughness + 0.04, 0.42, 0.74)
                material.emissive = swatch.clone().multiplyScalar(0.07)
                material.emissiveIntensity = 0.18
                material.flatShading = true
                child.material = material
                child.castShadow = true
                child.receiveShadow = true
                index++
            }
        })
    }

    setAnimation()
    {
        this.animation = {}
        this.animation.mixer = new THREE.AnimationMixer(this.model)
        this.animation.action = this.animation.mixer.clipAction(this.resource.animations[0])
        this.animation.action.setLoop(THREE.LoopOnce)
        this.animation.action.clampWhenFinished = true

        this.animation.mixer.addEventListener('finished', () =>
        {
            this.open()
        })
    }

    // Start the incubation countdown
    hatch()
    {
        if(this.state !== 'idle')
        {
            return false
        }

        this.state = 'waiting'
        this.timer = this.config.hatch.delay
        this.trigger('hatchStart')

        return true
    }

    // The box finished unfolding
    open()
    {
        this.state = 'open'
        this.model.visible = false
        this.trigger('hatched')
    }

    // Bring a fresh box back
    reset()
    {
        this.state = 'idle'
        this.animation.action.stop()
        this.animation.mixer.setTime(0)
        this.model.visible = true
    }

    update(delta)
    {
        // Countdown before the box opens
        if(this.state === 'waiting')
        {
            this.timer -= delta
            if(this.timer <= 0)
            {
                this.state = 'opening'
                this.soundTimer = this.config.hatch.soundOffset
                this.animation.action.reset().play()
            }
        }

        // Pop slightly after the lid starts moving
        if(this.state === 'opening' && this.soundTimer > 0)
        {
            this.soundTimer -= delta
            if(this.soundTimer <= 0)
            {
                this.sound.play('popSound')
            }
        }

        this.animation.mixer.update(delta)
    }
}
