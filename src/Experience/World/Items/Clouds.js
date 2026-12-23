import * as THREE from 'three'
import gsap from 'gsap'
import Experience from '../../Experience.js'
import EventEmitter from '../../Utils/EventEmitter.js'
import { createPile, createVinyl } from '../shapes.js'

export const CLOUD = [[- 1, - 0.05, 0, 0.55], [- 0.35, 0.3, 0.05, 0.78], [0.5, 0.18, 0, 0.68], [1.15, - 0.08, 0, 0.46], [0.1, - 0.15, 0.3, 0.6]]

// x and y across the play area, distance, size
const SPOTS = [[0.1, 0.27, - 2.6, 0.72], [0.93, 0.27, - 3.4, 0.62], [0.7, 0.29, - 7, 0.55]]

// Solid clouds that drift, and rain a little when you tap them
export default class Clouds extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.stage = this.experience.world.stage
        this.camera = this.experience.camera
        this.time = this.experience.time
        this.point = new THREE.Vector2()
        this.presence = { value: 1 } // 0 while a storm has the sky

        this.geometry = createPile(CLOUD)
        this.material = createVinyl('#ffffff', { roughness: 0.75, clearcoat: 0 })
        this.clouds = SPOTS.map(([x, y, z, size]) =>
        {
            const mesh = new THREE.Mesh(this.geometry, this.material)
            this.experience.scene.add(mesh)
            return { mesh, x, y, z, size, homeX: 0, homeY: 0, squash: 0 }
        })
        this.layout()
    }

    layout()
    {
        const { play } = this.stage
        for(const cloud of this.clouds)
        {
            this.camera.reach(play.left + (play.right - play.left) * cloud.x, play.top - (play.top - play.bottom) * cloud.y, cloud.z, this.point, this.camera.rest)
            cloud.homeX = this.point.x
            cloud.homeY = this.point.y
        }
    }

    setHidden(hidden)
    {
        gsap.killTweensOf(this.presence)
        gsap.to(this.presence, { value: hidden ? 0 : 1, duration: 0.4, ease: hidden ? 'power2.in' : 'back.out(1.6)' })
    }

    pick(x, y)
    {
        for(const cloud of this.clouds)
        {
            const { position } = cloud.mesh
            const { x: atX, y: atY } = this.camera.reach(x, y, position.z, this.point)
            if(this.presence.value > 0.5 && Math.abs(atX - position.x) < 1.6 * cloud.size && Math.abs(atY - position.y) < cloud.size)
            {
                return cloud
            }
        }
        return null
    }

    tap(cloud)
    {
        cloud.squash = 1
        this.trigger('tap', [cloud.mesh.position.x, cloud.mesh.position.y - 0.5])
    }

    update(delta)
    {
        const seconds = this.camera.reducedMotion ? 0 : this.time.elapsed * 0.001
        for(let i = 0; i < this.clouds.length; i++)
        {
            const { mesh, homeX, homeY, z, size } = this.clouds[i]
            const cloud = this.clouds[i]
            cloud.squash = Math.max(0, cloud.squash - delta * 1.8)
            const wobble = Math.sin(cloud.squash * 16) * cloud.squash * 0.22
            const scale = Math.max(size * this.presence.value, 0.0001)
            mesh.position.set(homeX + Math.sin(seconds * 0.16 + i * 2) * 0.3, homeY + Math.sin(seconds * 0.6 + i) * 0.06, z)
            mesh.scale.set(scale * (1 + wobble), scale * (1 - wobble), scale)
        }
    }

    destroy()
    {
        gsap.killTweensOf(this.presence)
        this.clouds.forEach(({ mesh }) => mesh.removeFromParent())
        this.geometry.dispose()
        this.material.dispose()
    }
}
