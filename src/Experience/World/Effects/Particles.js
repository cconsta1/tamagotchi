import * as THREE from 'three'
import Experience from '../../Experience.js'
import { ITEM_BOX } from '../../Art/Art.js'
import { createArtPlane, createStickerMaterial } from '../Sticker.js'

// How each kind flies: speed, upward push, gravity factor, life, size
const KINDS = {
    star: { speed: 4.2, up: 3, gravity: 1, life: 0.9, size: 0.26 },
    heart: { speed: 1.5, up: 2.2, gravity: - 0.12, life: 1.1, size: 0.3 },
    bubble: { speed: 1.4, up: 1.2, gravity: - 0.16, life: 1.4, size: 0.24 },
    drop: { speed: 2.4, up: 3, gravity: 1.1, life: 0.7, size: 0.2 }
}

// A fixed pool of tiny stickers, nothing is created while playing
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
        this.geometry = createArtPlane(ITEM_BOX, this.experience.config.stage.artUnit)
        this.materials = {}
        for(const kind in KINDS)
        {
            this.materials[kind] = createStickerMaterial(this.experience.resources.items[kind].map)
        }

        this.pool = []
        for(let i = 0; i < this.config.max; i++)
        {
            const mesh = new THREE.Mesh(this.geometry, this.materials.star)
            mesh.visible = false
            this.scene.add(mesh)
            this.pool.push({ mesh, kind: KINDS.star, velocityX: 0, velocityY: 0, spin: 0, age: 0, life: 0, size: 0 })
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
            particle.spin = (Math.random() - 0.5) * 8
            particle.age = 0
            particle.life = kind.life * (0.7 + Math.random() * 0.5)
            particle.size = kind.size * (0.7 + Math.random() * 0.6)
            particle.mesh.material = this.materials[name]
            particle.mesh.position.set(x + Math.cos(angle) * spread, y + Math.sin(angle) * spread, 8 + i * 0.01)
            particle.mesh.rotation.z = angle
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

            particle.velocityY -= this.config.gravity * particle.kind.gravity * delta
            particle.velocityX *= Math.exp(- delta * 1.5)
            particle.mesh.position.x += particle.velocityX * delta
            particle.mesh.position.y += particle.velocityY * delta
            particle.mesh.rotation.z += particle.spin * delta
            particle.mesh.scale.setScalar(particle.size * Math.min(1, ratio * 8) * (1 - Math.max(0, ratio - 0.7) / 0.3))
        }
    }

    destroy()
    {
        for(const { mesh } of this.pool)
        {
            this.scene.remove(mesh)
        }
        this.geometry.dispose()
        for(const kind in this.materials)
        {
            this.materials[kind].dispose()
        }
    }
}
