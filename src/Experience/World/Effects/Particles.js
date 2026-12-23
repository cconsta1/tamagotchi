import * as THREE from 'three'
import Experience from '../../Experience.js'
import { createVinyl, shapes } from '../shapes.js'

// How each kind flies: speed, upward push, gravity factor, life, size
const KINDS = {
    star: { speed: 4.2, up: 3, gravity: 1, life: 0.9, size: 0.15, colour: 'yellow' },
    heart: { speed: 1.5, up: 2.2, gravity: - 0.12, life: 1.1, size: 0.17, colour: 'red' },
    bubble: { speed: 1.4, up: 1.2, gravity: - 0.16, life: 1.4, size: 0.18, colour: 'white' },
    drop: { speed: 2.4, up: 3, gravity: 1.1, life: 0.7, size: 0.14, colour: 'blue' }
}

// A fixed pool of tiny solid shapes, nothing is created while playing
export default class Particles
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.config = this.experience.config.particles

        // Setup
        this.next = 0
        this.setPool()
    }

    setPool()
    {
        const { swatch } = this.experience.config.palette
        this.models = {}
        for(const name in KINDS)
        {
            const see = name === 'bubble' ? { transparent: true, opacity: 0.55, roughness: 0.05 } : {}
            this.models[name] = { geometry: shapes[name](), material: createVinyl(swatch[KINDS[name].colour], see) }
        }

        this.pool = []
        for(let i = 0; i < this.config.max; i++)
        {
            const mesh = new THREE.Mesh(this.models.star.geometry, this.models.star.material)
            mesh.visible = false
            this.scene.add(mesh)
            this.pool.push({ mesh, kind: KINDS.star, velocityX: 0, velocityY: 0, velocityZ: 0, spin: 0, age: 0, life: 0, size: 0 })
        }
    }

    emit(name, x, y, count = 6, spread = 0.3)
    {
        const kind = KINDS[name]
        for(let i = 0; i < count; i++)
        {
            const particle = this.pool[this.next]
            this.next = (this.next + 1) % this.pool.length
            const angle = Math.random() * Math.PI * 2
            const speed = kind.speed * (0.4 + Math.random() * 0.6)
            particle.kind = kind
            particle.velocityX = Math.cos(angle) * speed
            particle.velocityY = Math.sin(angle) * speed + kind.up
            particle.velocityZ = Math.random() * speed
            particle.spin = (Math.random() - 0.5) * 8
            particle.age = 0
            particle.life = kind.life * (0.7 + Math.random() * 0.5)
            particle.size = kind.size * (0.7 + Math.random() * 0.6)
            particle.mesh.geometry = this.models[name].geometry
            particle.mesh.material = this.models[name].material
            particle.mesh.position.set(x + Math.cos(angle) * spread, y + Math.sin(angle) * spread, 1)
            particle.mesh.rotation.set(0, name === 'star' ? angle : 0, 0)
            particle.mesh.visible = true
        }
    }

    update(delta)
    {
        for(let i = 0; i < this.pool.length; i++)
        {
            const particle = this.pool[i]
            if(!particle.mesh.visible)
            {
                continue
            }

            particle.age += delta
            const ratio = particle.age / particle.life
            if(ratio >= 1)
            {
                particle.mesh.visible = false
                continue
            }

            const { mesh } = particle
            particle.velocityY -= this.config.gravity * particle.kind.gravity * delta
            particle.velocityX *= Math.exp(- delta * 1.5)
            mesh.position.x += particle.velocityX * delta
            mesh.position.y += particle.velocityY * delta
            mesh.position.z += particle.velocityZ * delta
            mesh.rotation.y += particle.spin * delta
            mesh.scale.setScalar(particle.size * Math.min(1, ratio * 8) * (1 - Math.max(0, ratio - 0.7) / 0.3))
        }
    }

    destroy()
    {
        for(const { mesh } of this.pool)
        {
            this.scene.remove(mesh)
        }
        for(const name in this.models)
        {
            this.models[name].geometry.dispose()
            this.models[name].material.dispose()
        }
    }
}
