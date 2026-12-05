import * as THREE from 'three'
import Experience from '../../Experience.js'

export default class Mess
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.config = this.experience.config.mess

        // Setup
        this.items = []
        this.timer = this.config.spawnInterval
        this.position = new THREE.Vector3()
        this.direction = new THREE.Vector3()

        this.setGeometry()
        this.setMaterial()
    }

    setGeometry()
    {
        this.geometry = new THREE.IcosahedronGeometry(0.35, 0)
    }

    setMaterial()
    {
        this.material = new THREE.MeshStandardMaterial({
            color: '#b89682',
            roughness: 0.68,
            metalness: 0.08,
            flatShading: true
        })
    }

    // Drop a bit of scrap behind the pet, away from other scraps
    spawn(target)
    {
        target.getWorldDirection(this.direction)

        for(let attempt = 0; attempt < this.config.maxAttempts; attempt++)
        {
            this.position.set(
                target.position.x - this.direction.x * 2 + (Math.random() - 0.5) * 2,
                0.25,
                target.position.z - this.direction.z * 2 + (Math.random() - 0.5) * 2
            )

            const overlaps = this.items.some((item) => item.position.distanceTo(this.position) < this.config.minSpacing)
            if(!overlaps)
            {
                this.add(this.position)
                return
            }
        }
    }

    add(position)
    {
        // Slight colour variation per scrap
        const material = this.material.clone()
        material.color.offsetHSL((Math.random() - 0.5) * 0.06, (Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.08)

        const mesh = new THREE.Mesh(this.geometry, material)
        mesh.position.copy(position)
        mesh.rotation.y = Math.random() * Math.PI * 2
        mesh.castShadow = true
        mesh.receiveShadow = true
        this.scene.add(mesh)
        this.items.push(mesh)
    }

    clearAll()
    {
        for(const item of this.items)
        {
            this.scene.remove(item)
            item.material.dispose()
        }
        this.items = []
    }

    resetTimer()
    {
        this.timer = this.config.spawnInterval
    }

    update(delta, target)
    {
        this.timer -= delta
        if(this.timer <= 0)
        {
            this.timer = this.config.spawnInterval
            this.spawn(target)
        }
    }

    destroy()
    {
        this.clearAll()
        this.geometry.dispose()
        this.material.dispose()
    }
}
