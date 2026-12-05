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
        this.environment = this.experience.world.environment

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
        this.model.scale.setScalar(0.42)
        this.scene.add(this.model)

        // Toon material, the texture keeps its baked shading
        this.model.traverse((child) =>
        {
            if(child.isMesh)
            {
                const original = child.material
                child.material = this.createMaterial(original.map)
                original.dispose()
                child.castShadow = true
                child.receiveShadow = true
            }
        })
    }

    // The texture is pure blue box and pure red ribbon: remap both to pastels
    createMaterial(map)
    {
        const palette = this.config.palette.giftBox
        const material = this.environment.createToonMaterial({ map, side: THREE.DoubleSide })

        material.onBeforeCompile = (shader) =>
        {
            shader.uniforms.uBoxColor = { value: new THREE.Color(palette.box) }
            shader.uniforms.uRibbonColor = { value: new THREE.Color(palette.ribbon) }

            shader.fragmentShader = shader.fragmentShader
                .replace(
                    '#include <common>',
                    `#include <common>
                    uniform vec3 uBoxColor;
                    uniform vec3 uRibbonColor;`
                )
                .replace(
                    '#include <map_fragment>',
                    `vec4 boxTexel = texture2D(map, vMapUv);
                    float ribbonMask = smoothstep(- 0.1, 0.1, boxTexel.r - boxTexel.b);
                    float bakedShade = smoothstep(0.02, 0.6, max(boxTexel.r, boxTexel.b));
                    diffuseColor.rgb *= mix(uBoxColor, uRibbonColor, ribbonMask) * mix(0.55, 1.0, bakedShade);`
                )
        }

        return material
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

    // Already hatched in a previous visit
    skip()
    {
        this.state = 'open'
        this.model.visible = false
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
