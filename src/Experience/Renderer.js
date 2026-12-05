import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import Experience from './Experience.js'

export default class Renderer
{
    constructor()
    {
        this.experience = new Experience()
        this.canvas = this.experience.canvas
        this.sizes = this.experience.sizes
        this.scene = this.experience.scene
        this.camera = this.experience.camera
        this.debug = this.experience.debug
        this.config = this.experience.config.render

        // Debug
        if(this.debug.active)
        {
            this.debugFolder = this.debug.ui.addFolder('Renderer')
        }

        this.setInstance()
        this.setPostProcess()
    }

    setInstance()
    {
        this.instance = new THREE.WebGLRenderer({
            canvas: this.canvas,
            antialias: true,
            powerPreference: 'high-performance'
        })
        this.instance.outputColorSpace = THREE.SRGBColorSpace
        this.instance.toneMapping = {
            neutral: THREE.NeutralToneMapping,
            aces: THREE.ACESFilmicToneMapping,
            agx: THREE.AgXToneMapping
        }[this.config.toneMapping]
        this.instance.toneMappingExposure = this.config.toneMappingExposure
        this.instance.shadowMap.enabled = true
        this.instance.shadowMap.type = THREE.PCFShadowMap
        this.instance.setSize(this.sizes.width, this.sizes.height)
        this.instance.setPixelRatio(this.sizes.pixelRatio)

        // Debug
        if(this.debug.active)
        {
            this.debugFolder
                .add(this.instance, 'toneMapping', {
                    ACESFilmic: THREE.ACESFilmicToneMapping,
                    AgX: THREE.AgXToneMapping,
                    Neutral: THREE.NeutralToneMapping
                })
            this.debugFolder.add(this.instance, 'toneMappingExposure').min(0.3).max(2).step(0.01)
        }
    }

    // Render pass, subtle bloom on emissive things only, then tone mapping and sRGB
    setPostProcess()
    {
        this.postProcess = {}

        // Multisampled half float target keeps antialiasing and HDR values for bloom
        this.postProcess.renderTarget = new THREE.WebGLRenderTarget(this.sizes.width, this.sizes.height, {
            type: THREE.HalfFloatType,
            samples: 4
        })
        this.postProcess.composer = new EffectComposer(this.instance, this.postProcess.renderTarget)
        this.postProcess.composer.setSize(this.sizes.width, this.sizes.height)
        this.postProcess.composer.setPixelRatio(this.sizes.pixelRatio)

        this.postProcess.renderPass = new RenderPass(this.scene, this.camera.instance)
        this.postProcess.composer.addPass(this.postProcess.renderPass)

        const bloom = this.config.bloom
        this.postProcess.bloomPass = new UnrealBloomPass(
            new THREE.Vector2(this.sizes.width, this.sizes.height),
            bloom.strength,
            bloom.radius,
            bloom.threshold
        )
        this.postProcess.composer.addPass(this.postProcess.bloomPass)

        this.postProcess.outputPass = new OutputPass()
        this.postProcess.composer.addPass(this.postProcess.outputPass)

        // Quality: off on small screens
        this.postProcess.enabled = this.sizes.width >= this.config.postMinWidth

        // Debug
        if(this.debug.active)
        {
            this.debugFolder.add(this.postProcess, 'enabled').name('postProcess')
            this.debugFolder.add(this.postProcess.bloomPass, 'enabled').name('bloom')
            this.debugFolder.add(this.postProcess.bloomPass, 'strength').min(0).max(2).step(0.01).name('bloomStrength')
            this.debugFolder.add(this.postProcess.bloomPass, 'radius').min(0).max(1.5).step(0.01).name('bloomRadius')
            this.debugFolder.add(this.postProcess.bloomPass, 'threshold').min(0).max(3).step(0.01).name('bloomThreshold')
        }
    }

    resize()
    {
        this.instance.setSize(this.sizes.width, this.sizes.height)
        this.instance.setPixelRatio(this.sizes.pixelRatio)

        this.postProcess.composer.setSize(this.sizes.width, this.sizes.height)
        this.postProcess.composer.setPixelRatio(this.sizes.pixelRatio)
    }

    update()
    {
        if(this.postProcess.enabled)
        {
            this.postProcess.composer.render()
        }
        else
        {
            this.instance.render(this.scene, this.camera.instance)
        }
    }

    destroy()
    {
        this.postProcess.composer.dispose()
        this.postProcess.renderTarget.dispose()
        this.postProcess.bloomPass.dispose()
        this.postProcess.outputPass.dispose()
        this.instance.dispose()
    }
}
