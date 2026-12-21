import * as THREE from 'three'
import gsap from 'gsap'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import Experience from '../Experience.js'

export default class Environment
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.renderer = this.experience.renderer
        this.debug = this.experience.debug
        this.palette = this.experience.config.palette
        this.config = this.experience.config.render

        // Debug
        if(this.debug.active)
        {
            this.debugFolder = this.debug.ui.addFolder('Environment')
        }

        this.setToonGradient()
        this.setSky()
        this.setKeyLight()
        this.setRimLight()
        this.setHemisphereLight()
        this.setEnvironmentMap()
        this.setDayNight()
    }

    // A few hard steps of light, shared by every toon material
    setToonGradient()
    {
        const steps = this.config.toonSteps
        const data = new Uint8Array(steps.length)
        for(let i = 0; i < steps.length; i++)
        {
            data[i] = Math.round(steps[i] * 255)
        }

        this.toonGradient = new THREE.DataTexture(data, steps.length, 1, THREE.RedFormat)
        this.toonGradient.minFilter = THREE.NearestFilter
        this.toonGradient.magFilter = THREE.NearestFilter
        this.toonGradient.generateMipmaps = false
        this.toonGradient.needsUpdate = true
    }

    createToonMaterial(parameters = {})
    {
        return new THREE.MeshToonMaterial({ gradientMap: this.toonGradient, ...parameters })
    }

    // Three flat sky bands on the inside of a big sphere, edges antialiased by fwidth
    setSky()
    {
        this.sky = {}
        this.sky.geometry = new THREE.SphereGeometry(50, 32, 16)
        this.sky.material = new THREE.ShaderMaterial({
            side: THREE.BackSide,
            depthWrite: false,
            uniforms:
            {
                uTopColor: { value: new THREE.Color() },
                uHorizonColor: { value: new THREE.Color() },
                uBottomColor: { value: new THREE.Color() },
                uTopEdge: { value: this.config.skyBands.top },
                uBottomEdge: { value: this.config.skyBands.bottom }
            },
            vertexShader: `
                varying vec3 vDirection;

                void main()
                {
                    vDirection = normalize(position);
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                uniform vec3 uTopColor;
                uniform vec3 uHorizonColor;
                uniform vec3 uBottomColor;
                uniform float uTopEdge;
                uniform float uBottomEdge;

                varying vec3 vDirection;

                void main()
                {
                    float height = vDirection.y;
                    float edge = fwidth(height);
                    vec3 color = mix(uHorizonColor, uTopColor, smoothstep(uTopEdge - edge, uTopEdge + edge, height));
                    color = mix(color, uBottomColor, 1.0 - smoothstep(uBottomEdge - edge, uBottomEdge + edge, height));
                    gl_FragColor = vec4(color, 1.0);

                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }
            `
        })
        this.sky.mesh = new THREE.Mesh(this.sky.geometry, this.sky.material)
        this.sky.mesh.renderOrder = - 1
        this.sky.mesh.frustumCulled = false
        this.scene.add(this.sky.mesh)
    }

    // Warm key light, the only shadow caster, with a camera hugging the island
    setKeyLight()
    {
        this.keyLight = new THREE.DirectionalLight('#ffffff', this.config.keyIntensity)
        this.keyLight.position.set(- 6, 11, 7)
        this.keyLight.castShadow = true
        const shadow = this.config.shadow
        this.keyLight.shadow.mapSize.set(shadow.mapSize, shadow.mapSize)
        this.keyLight.shadow.camera.left = - shadow.extent
        this.keyLight.shadow.camera.right = shadow.extent
        this.keyLight.shadow.camera.top = shadow.extent
        this.keyLight.shadow.camera.bottom = - shadow.extent
        this.keyLight.shadow.camera.near = 2
        this.keyLight.shadow.camera.far = 32
        this.keyLight.shadow.bias = shadow.bias
        this.keyLight.shadow.normalBias = shadow.normalBias
        this.scene.add(this.keyLight)

        // Debug
        if(this.debug.active)
        {
            this.debugFolder.add(this.keyLight.position, 'x').min(- 20).max(20).step(0.1).name('keyX')
            this.debugFolder.add(this.keyLight.position, 'y').min(0).max(20).step(0.1).name('keyY')
            this.debugFolder.add(this.keyLight.position, 'z').min(- 20).max(20).step(0.1).name('keyZ')
            this.debugFolder.add(this.keyLight.shadow, 'bias').min(- 0.003).max(0.003).step(0.0001).name('shadowBias')
            this.debugFolder.add(this.keyLight.shadow, 'normalBias').min(0).max(0.1).step(0.001).name('shadowNormalBias')
        }
    }

    // Cool back light from behind the island: dark by day, edges the silhouettes at night
    setRimLight()
    {
        this.rimLight = new THREE.DirectionalLight('#ffffff', 0)
        this.rimLight.position.set(7, 7, - 10)
        this.scene.add(this.rimLight)
    }

    setHemisphereLight()
    {
        this.hemisphereLight = new THREE.HemisphereLight('#ffffff', '#ffffff', this.config.hemiIntensity)
        this.scene.add(this.hemisphereLight)
    }

    // Soft reflections for the few non-toon materials
    setEnvironmentMap()
    {
        const pmrem = new THREE.PMREMGenerator(this.renderer.instance)
        const room = new RoomEnvironment()
        this.environmentMap = pmrem.fromScene(room, 0.04).texture
        room.dispose()
        pmrem.dispose()

        this.scene.environment = this.environmentMap
        this.scene.environmentIntensity = this.config.environmentIntensity

        // Debug
        if(this.debug.active)
        {
            this.debugFolder.add(this.scene, 'environmentIntensity').min(0).max(2).step(0.01)
        }
    }

    // Blend 0 is day, 1 is night: lights and sky follow
    setDayNight()
    {
        this.dayNight = { value: 0 }

        this.colors = {}
        for(const key of ['skyTop', 'skyHorizon', 'skyBottom', 'key', 'hemiSky', 'hemiGround', 'rim'])
        {
            this.colors[key] = {
                day: new THREE.Color(this.palette.day[key]),
                night: new THREE.Color(this.palette.night[key])
            }
        }

        this.applyDayNight()

        // Debug
        if(this.debug.active)
        {
            this.debugFolder
                .add(this.dayNight, 'value')
                .min(0)
                .max(1)
                .step(0.001)
                .name('night')
                .onChange(() =>
                {
                    this.applyDayNight()
                })
        }
    }

    applyDayNight()
    {
        const blend = this.dayNight.value

        this.mixColor(this.sky.material.uniforms.uTopColor.value, 'skyTop', blend)
        this.mixColor(this.sky.material.uniforms.uHorizonColor.value, 'skyHorizon', blend)
        this.mixColor(this.sky.material.uniforms.uBottomColor.value, 'skyBottom', blend)
        this.mixColor(this.keyLight.color, 'key', blend)
        this.mixColor(this.hemisphereLight.color, 'hemiSky', blend)
        this.mixColor(this.hemisphereLight.groundColor, 'hemiGround', blend)
        this.mixColor(this.rimLight.color, 'rim', blend)

        this.keyLight.intensity = THREE.MathUtils.lerp(this.config.keyIntensity, this.config.nightKeyIntensity, blend)
        this.hemisphereLight.intensity = THREE.MathUtils.lerp(this.config.hemiIntensity, this.config.nightHemiIntensity, blend)
        this.rimLight.intensity = this.config.nightRimIntensity * blend
        this.scene.environmentIntensity = THREE.MathUtils.lerp(this.config.environmentIntensity, this.config.environmentIntensity * 0.3, blend)
    }

    // Runs every frame of the day/night tween, so a method rather than a closure
    mixColor(target, key, blend)
    {
        target.lerpColors(this.colors[key].day, this.colors[key].night, blend)
    }

    // Lights off for bedtime, on again in the morning
    setNight(night, duration = 2.5)
    {
        gsap.to(this.dayNight, {
            value: night ? 1 : 0,
            duration,
            ease: 'sine.inOut',
            overwrite: true,
            onUpdate: () =>
            {
                this.applyDayNight()
            }
        })
    }
}
