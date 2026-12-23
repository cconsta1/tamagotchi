import * as THREE from 'three'
import Experience from '../../Experience.js'

const SIZE = 112 // CSS pixels

// Photo booth for the album: poses a robot in each look and hands back a picture
export default class Portraits
{
    constructor()
    {
        this.experience = new Experience()
        this.renderer = this.experience.renderer
        this.pictures = new Map()
        this.robot = null
    }

    // Built the first time somebody opens the album
    setBooth()
    {
        this.scene = new THREE.Scene()
        this.scene.environment = this.renderer.reflections.texture
        this.scene.environmentIntensity = 0.5
        const lamp = new THREE.DirectionalLight('#ffffff', 1.8)
        lamp.position.set(- 3, 5, 6)
        this.scene.add(lamp, new THREE.HemisphereLight('#ffffff', '#b8cdf0', 0.6))
        this.camera = new THREE.PerspectiveCamera(21, 1, 1, 40)
        this.camera.position.set(0, 3.1, 14.5)
        this.camera.lookAt(0, 2.72, 0)

        this.robot = this.experience.world.robots.createRobot()
        this.robot.play('Idle')
        this.robot.update(0.4)
        this.robot.group.rotation.y = - 0.35
        this.scene.add(this.robot.group)
        this.shade = new THREE.MeshBasicMaterial({ color: this.experience.config.palette.swatch.hole, toneMapped: false })
    }

    has(key)
    {
        return this.pictures.has(key)
    }

    // paper is the page behind it. An unknown look is only a silhouette
    get(key, paper)
    {
        if(!this.pictures.has(key))
        {
            const unknown = key === 'unknown'
            this.robot ?? this.setBooth()
            this.robot.setLook(...(unknown ? ['none', 'none'] : key.split('-')))
            this.robot.setPlain(unknown)
            this.scene.overrideMaterial = unknown ? this.shade : null
            this.pictures.set(key, this.renderer.capture(this.scene, this.camera, SIZE, paper))
        }
        return this.pictures.get(key)
    }

    destroy()
    {
        this.robot?.destroy()
        this.shade?.dispose()
        this.pictures.clear()
    }
}
