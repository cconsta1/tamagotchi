import * as THREE from 'three'
import gsap from 'gsap'

import Debug from './Utils/Debug.js'
import Sizes from './Utils/Sizes.js'
import Time from './Utils/Time.js'
import Resources from './Utils/Resources.js'
import Sound from './Utils/Sound.js'
import Storage from './Utils/Storage.js'
import Pointer from './Utils/Pointer.js'
import Camera from './Camera.js'
import Renderer from './Renderer.js'
import World from './World/World.js'
import UI from './UI/UI.js'
import config from './Config.js'
import sources from './sources.js'

let instance = null

export default class Experience
{
    constructor(_canvas)
    {
        // Singleton
        if(instance)
        {
            return instance
        }
        instance = this

        // Global access
        window.experience = this

        // Options
        this.canvas = _canvas
        this.config = config

        // Setup
        this.debug = new Debug()
        this.sizes = new Sizes()
        this.time = new Time()
        this.time.maxDelta = this.config.time.maxDelta
        this.scene = new THREE.Scene()
        this.resources = new Resources(sources)
        this.storage = new Storage()
        this.sound = new Sound()
        this.camera = new Camera()
        this.pointer = new Pointer()
        this.renderer = new Renderer()
        this.world = new World()
        this.ui = new UI()

        // GSAP runs on our clock instead of its own requestAnimationFrame
        gsap.ticker.remove(gsap.updateRoot)

        // Resize event
        this.sizes.on('resize', () =>
        {
            this.resize()
        })

        // Time tick event
        this.time.on('tick', () =>
        {
            this.update()
        })
    }

    resize()
    {
        this.camera.resize()
        this.renderer.resize()
        this.world.resize()
    }

    update()
    {
        gsap.updateRoot(this.time.elapsed * 0.001)
        this.camera.update()
        this.world.update()
        this.ui.update()
        this.renderer.update()
    }

    destroy()
    {
        this.sizes.off('resize')
        this.time.off('tick')

        // Traverse the whole scene
        this.scene.traverse((child) =>
        {
            if(child.isMesh || child.isPoints || child.isSprite)
            {
                child.geometry.dispose()

                const materials = Array.isArray(child.material) ? child.material : [child.material]
                for(const material of materials)
                {
                    // Textures and other disposable uniforms
                    for(const key in material)
                    {
                        const value = material[key]
                        if(value && typeof value.dispose === 'function')
                        {
                            value.dispose()
                        }
                    }
                    material.dispose()
                }
            }
        })

        gsap.globalTimeline.clear()
        gsap.ticker.add(gsap.updateRoot)

        this.world.destroy()
        this.ui.destroy()
        this.pointer.destroy()
        this.camera.destroy()
        this.renderer.destroy()
        this.sound.destroy()
        this.storage.destroy()
        this.resources.destroy()
        this.time.destroy()
        this.sizes.destroy()
        this.debug.destroy()

        instance = null
        window.experience = null
    }
}
