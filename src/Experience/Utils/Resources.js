import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import Experience from '../Experience.js'
import EventEmitter from './EventEmitter.js'
import Rasterizer from './Rasterizer.js'

export default class Resources extends EventEmitter
{
    constructor(sources)
    {
        super()

        this.experience = new Experience()

        // Optional slots have no path yet and are skipped
        this.sources = sources.filter((source) => source.path || source.type === 'sticker')

        // Setup
        this.items = {}
        this.toLoad = this.sources.length
        this.loaded = 0
        this.destroyed = false
        this.rasterizer = new Rasterizer(this.experience.config.sticker.halo, this.experience.config.stage.artUnit)

        // Audio is fetched as raw bytes, Sound decodes it once audio is unlocked
        this.gltfLoader = new GLTFLoader()
        this.audioLoader = new THREE.FileLoader()
        this.audioLoader.setResponseType('arraybuffer')

        this.startLoading()
    }

    startLoading()
    {
        for(const source of this.sources)
        {
            const request = source.type === 'sticker'
                ? this.rasterizer.rasterize(source.piece, source.size, source)
                : source.type === 'gltf'
                    ? this.gltfLoader.loadAsync(source.path)
                    : this.audioLoader.loadAsync(source.path)

            request
                .then((item) =>
                {
                    this.sourceLoaded(source, item)
                })
                .catch((error) =>
                {
                    console.error(`Failed to load ${source.name}`, error)
                    this.trigger('error', [source])
                })
        }
    }

    sourceLoaded(source, item)
    {
        // Torn down while loading: nobody is left to use it
        if(this.destroyed)
        {
            this.disposeItem(item)
            return
        }

        this.items[source.name] = item
        this.loaded++
        this.trigger('progress', [this.loaded / this.toLoad])

        if(this.loaded === this.toLoad)
        {
            this.trigger('ready')
        }
    }

    disposeItem(item)
    {
        item?.map?.dispose()
        item?.geometry?.dispose()

        // Models: every geometry, material and texture inside
        item?.scene?.traverse((child) =>
        {
            child.geometry?.dispose()
            child.skeleton?.dispose()
            child.material?.dispose()
        })
    }

    destroy()
    {
        this.destroyed = true
        for(const name in this.items)
        {
            this.disposeItem(this.items[name])
        }
        this.items = {}
    }
}
