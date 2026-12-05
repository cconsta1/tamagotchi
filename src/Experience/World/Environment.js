import * as THREE from 'three'
import Experience from '../Experience.js'

export default class Environment
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.debug = this.experience.debug
        this.palette = this.experience.config.palette

        // Debug
        if(this.debug.active)
        {
            this.debugFolder = this.debug.ui.addFolder('Environment')
        }

        this.setBackground()
        this.setHemisphereLight()
        this.setSunLight()
        this.setAccentLights()
    }

    setBackground()
    {
        this.backgroundWarm = new THREE.Color(this.palette.background)
        this.backgroundDusk = new THREE.Color(this.palette.backgroundDusk)

        this.scene.background = this.backgroundWarm.clone()
        this.scene.fog = new THREE.FogExp2(this.palette.fog, 0.0125)
    }

    setHemisphereLight()
    {
        this.hemisphereLight = new THREE.HemisphereLight('#ffe8d4', '#f1c4a8', 0.62)
        this.hemisphereLight.position.set(0, 25, 0)
        this.scene.add(this.hemisphereLight)
    }

    // Warm key light, the only shadow caster
    setSunLight()
    {
        this.sunLight = new THREE.DirectionalLight('#f8c18c', 1.75)
        this.sunLight.position.set(- 7, 10, 6)
        this.sunLight.castShadow = true
        this.sunLight.shadow.mapSize.set(2048, 2048)
        this.sunLight.shadow.camera.left = - 14
        this.sunLight.shadow.camera.right = 14
        this.sunLight.shadow.camera.top = 12
        this.sunLight.shadow.camera.bottom = - 10
        this.sunLight.shadow.camera.near = 1
        this.sunLight.shadow.camera.far = 40
        this.sunLight.shadow.bias = - 0.00025
        this.sunLight.shadow.normalBias = 0.03
        this.scene.add(this.sunLight)

        // Debug
        if(this.debug.active)
        {
            this.debugFolder.add(this.sunLight, 'intensity').min(0).max(5).step(0.01).name('sunIntensity')
            this.debugFolder.add(this.sunLight.position, 'x').min(- 20).max(20).step(0.1).name('sunX')
            this.debugFolder.add(this.sunLight.position, 'y').min(0).max(20).step(0.1).name('sunY')
            this.debugFolder.add(this.sunLight.position, 'z').min(- 20).max(20).step(0.1).name('sunZ')
        }
    }

    setAccentLights()
    {
        this.fillLight = new THREE.DirectionalLight('#d7e4f6', 0.72)
        this.fillLight.position.set(6, 5, - 2)
        this.scene.add(this.fillLight)

        this.rimLight = new THREE.PointLight('#f3c7d6', 1.1, 20, 1.4)
        this.rimLight.position.set(2.5, 4.5, - 6)
        this.scene.add(this.rimLight)

        this.glowLight = new THREE.SpotLight('#ffe5c6', 0.5, 40, Math.PI / 5, 0.4)
        this.glowLight.position.set(- 4, 8, 2)
        this.glowLight.target.position.set(0, 1.5, 0)
        this.scene.add(this.glowLight, this.glowLight.target)

        this.baseIntensities = {
            hemisphere: this.hemisphereLight.intensity,
            sun: this.sunLight.intensity,
            fill: this.fillLight.intensity,
            rim: this.rimLight.intensity,
            glow: this.glowLight.intensity
        }
    }

    // The scene dims as the battery drains, level from 0 to 1
    setPowerLevel(level)
    {
        const safe = THREE.MathUtils.clamp(level, 0.35, 1)

        this.hemisphereLight.intensity = THREE.MathUtils.lerp(0.35, this.baseIntensities.hemisphere, safe)
        this.sunLight.intensity = this.baseIntensities.sun * safe
        this.fillLight.intensity = THREE.MathUtils.lerp(0.25, this.baseIntensities.fill, safe)
        this.rimLight.intensity = this.baseIntensities.rim * THREE.MathUtils.lerp(0.6, 1, safe)
        this.glowLight.intensity = this.baseIntensities.glow * THREE.MathUtils.lerp(0.7, 1, safe)

        this.scene.fog.density = THREE.MathUtils.lerp(0.022, 0.0125, safe)
        this.scene.background.copy(this.backgroundWarm).lerp(this.backgroundDusk, 1 - safe)
    }
}
