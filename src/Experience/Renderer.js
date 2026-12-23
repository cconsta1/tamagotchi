import * as THREE from 'three'
import Experience from './Experience.js'

// Flat colours straight to the screen: no lights, no tone mapping, no post-processing
export default class Renderer
{
    constructor()
    {
        this.experience = new Experience()
        this.canvas = this.experience.canvas
        this.sizes = this.experience.sizes
        this.scene = this.experience.scene
        this.camera = this.experience.camera

        this.setInstance()
        this.setDebug()
    }

    setInstance()
    {
        this.instance = new THREE.WebGLRenderer({
            canvas: this.canvas,
            antialias: true, // Sticker edges use the MSAA samples through alpha to coverage
            powerPreference: 'high-performance'
        })
        this.instance.toneMapping = THREE.NoToneMapping
        this.resize()
    }

    setDebug()
    {
        const debug = this.experience.debug
        if(debug.active)
        {
            this.debugFolder = debug.ui.addFolder('Renderer')
            this.debugFolder.add(this.instance.info.render, 'calls').listen().disable()
            this.debugFolder.add(this.instance.info.memory, 'textures').listen().disable()
            this.debugFolder.add(this.instance.info.memory, 'geometries').listen().disable()
        }
    }

    resize()
    {
        this.instance.setPixelRatio(this.sizes.pixelRatio)
        this.instance.setSize(this.sizes.width, this.sizes.height)
    }

    update()
    {
        this.instance.render(this.scene, this.camera.instance)
    }

    destroy()
    {
        this.instance.dispose()
    }
}
