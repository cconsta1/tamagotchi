import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import Experience from './Experience.js'

export default class Camera
{
    constructor()
    {
        this.experience = new Experience()
        this.sizes = this.experience.sizes
        this.scene = this.experience.scene
        this.canvas = this.experience.canvas
        this.config = this.experience.config.camera

        this.setInstance()
        this.setControls()
    }

    setInstance()
    {
        this.instance = new THREE.PerspectiveCamera(this.config.fov, this.sizes.width / this.sizes.height, 0.1, 150)
        this.instance.position.fromArray(this.config.position)
        this.scene.add(this.instance)
    }

    // Orbit with limits: no pan, gentle zoom, stay above the floor
    setControls()
    {
        this.controls = new OrbitControls(this.instance, this.canvas)
        this.controls.target.fromArray(this.config.target)
        this.controls.enableDamping = true
        this.controls.dampingFactor = 0.08
        this.controls.enablePan = false
        this.controls.zoomSpeed = 0.6
        this.controls.minDistance = this.config.minDistance
        this.controls.maxDistance = this.config.maxDistance
        this.controls.minPolarAngle = Math.PI / 4.2
        this.controls.maxPolarAngle = Math.PI / 2.1
        this.controls.minAzimuthAngle = - Math.PI / 2.3
        this.controls.maxAzimuthAngle = Math.PI / 2.3
        this.controls.update()
    }

    resize()
    {
        this.instance.aspect = this.sizes.width / this.sizes.height
        this.instance.updateProjectionMatrix()
    }

    update()
    {
        this.controls.update()
    }

    destroy()
    {
        this.controls.dispose()
    }
}
