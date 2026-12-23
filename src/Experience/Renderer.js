import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import Experience from './Experience.js'

// Two layers: the world, then the sheet and whatever is in your hand on top of it
export default class Renderer
{
    constructor()
    {
        this.experience = new Experience()
        this.canvas = this.experience.canvas
        this.sizes = this.experience.sizes
        this.scene = this.experience.scene
        this.front = this.experience.front
        this.camera = this.experience.camera

        this.setInstance()
        this.setReflections()
        this.setDebug()
    }

    setInstance()
    {
        this.instance = new THREE.WebGLRenderer({
            canvas: this.canvas,
            antialias: true, // Sticker edges use the MSAA samples through alpha to coverage
            powerPreference: 'high-performance'
        })
        this.instance.autoClear = false
        this.instance.toneMapping = THREE.NeutralToneMapping // Keeps bright colours bright
        this.instance.shadowMap.enabled = true
        this.instance.shadowMap.type = THREE.PCFShadowMap
        this.resize()
    }

    // A soft studio to reflect: this is what makes the plastic look like plastic
    setReflections()
    {
        const generator = new THREE.PMREMGenerator(this.instance)
        const room = new RoomEnvironment()
        this.reflections = generator.fromScene(room, 0.04)
        room.dispose()
        generator.dispose()

        this.scene.environment = this.reflections.texture
        this.front.environment = this.reflections.texture
    }

    setDebug()
    {
        const debug = this.experience.debug
        if(debug.active)
        {
            this.debugFolder = debug.ui.addFolder('Renderer')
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
        this.instance.clear()
        this.instance.render(this.scene, this.camera.instance)
        this.instance.clearDepth()
        this.instance.render(this.front, this.camera.front)
    }

    // Draw one small square of another scene and copy it out. The frame is put back
    // straight away, so nothing shows on the page
    capture(scene, camera, size, background)
    {
        const pixels = Math.round(size * this.sizes.pixelRatio)
        this.instance.setViewport(0, 0, size, size)
        this.instance.setScissor(0, 0, size, size)
        this.instance.setScissorTest(true)
        this.instance.setClearColor(background)
        this.instance.clear()
        this.instance.render(scene, camera)

        const picture = document.createElement('canvas')
        picture.width = picture.height = pixels
        picture.getContext('2d').drawImage(this.canvas, 0, this.canvas.height - pixels, pixels, pixels, 0, 0, pixels, pixels)

        this.instance.setScissorTest(false)
        this.instance.setViewport(0, 0, this.sizes.width, this.sizes.height)
        return picture.toDataURL()
    }

    destroy()
    {
        this.reflections.dispose()
        this.instance.dispose()
    }
}
