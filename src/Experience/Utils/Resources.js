import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import EventEmitter from './EventEmitter.js'

export default class Resources extends EventEmitter
{
    constructor(sources)
    {
        super()

        // Optional slots have no path yet and are skipped
        this.sources = sources.filter((source) => source.path)

        // Setup
        this.items = {}
        this.toLoad = this.sources.length
        this.loaded = 0

        this.setLoaders()
        this.startLoading()
    }

    setLoaders()
    {
        this.loaders = {}

        // Models, the Draco decoder ships with three and is only fetched for compressed files
        this.loaders.dracoLoader = new DRACOLoader()
        this.loaders.gltfLoader = new GLTFLoader()
        this.loaders.gltfLoader.setDRACOLoader(this.loaders.dracoLoader)

        // Textures
        this.loaders.textureLoader = new THREE.TextureLoader()

        // Audio is fetched as raw bytes, Sound decodes it once audio is unlocked
        this.loaders.audioLoader = new THREE.FileLoader()
        this.loaders.audioLoader.setResponseType('arraybuffer')
    }

    startLoading()
    {
        // Nothing to load
        if(this.toLoad === 0)
        {
            window.requestAnimationFrame(() =>
            {
                this.trigger('ready')
            })
            return
        }

        // Load each source
        for(const source of this.sources)
        {
            const onLoad = (file) =>
            {
                this.sourceLoaded(source, file)
            }
            const onError = (error) =>
            {
                console.error(`Failed to load ${source.name} (${source.path})`, error)
                this.trigger('error', [source])
            }

            if(source.type === 'gltfModel')
            {
                this.loaders.gltfLoader.load(source.path, onLoad, undefined, onError)
            }
            else if(source.type === 'texture')
            {
                this.loaders.textureLoader.load(source.path, onLoad, undefined, onError)
            }
            else if(source.type === 'audio')
            {
                this.loaders.audioLoader.load(source.path, onLoad, undefined, onError)
            }
        }
    }

    sourceLoaded(source, file)
    {
        this.items[source.name] = file
        this.loaded++

        this.trigger('progress', [this.loaded / this.toLoad])

        if(this.loaded === this.toLoad)
        {
            this.trigger('ready')
        }
    }

    destroy()
    {
        this.loaders.dracoLoader.dispose()
    }
}
