import * as THREE from 'three'
import gsap from 'gsap'
import Experience from '../../Experience.js'

// Oil puddles and scrap bits that appear over time and get wiped away
export default class Mess
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.config = this.experience.config.mess
        this.palette = this.experience.config.palette.mess
        this.environment = this.experience.world.environment
        this.outline = this.experience.world.outline
        this.island = this.experience.world.island

        // Setup
        this.items = []
        this.timer = this.config.spawnInterval
        this.position = new THREE.Vector3()

        this.setGeometries()
        this.setMaterials()
    }

    setGeometries()
    {
        this.geometries = {
            puddle: new THREE.CircleGeometry(0.5, 20),
            scrap: new THREE.IcosahedronGeometry(0.22, 0),
            plate: new THREE.BoxGeometry(0.45, 0.08, 0.3),
            hitbox: new THREE.CylinderGeometry(0.85, 0.85, 0.6, 10)
        }
        this.geometries.puddle.rotateX(- Math.PI * 0.5)
    }

    setMaterials()
    {
        this.materials = {
            // Glossy so the environment map gives it an oily sheen
            oil: new THREE.MeshStandardMaterial({
                color: this.palette.oil,
                roughness: 0.12,
                metalness: 0.4,
                polygonOffset: true,
                polygonOffsetFactor: - 2
            }),
            scrap: this.environment.createToonMaterial({ color: this.palette.scrap }),
            rust: this.environment.createToonMaterial({ color: this.palette.rust }),
            hitbox: new THREE.MeshBasicMaterial({ visible: false })
        }
    }

    // A random free spot on the island, away from the pet, the charging pad and other messes
    findSpot(avoid)
    {
        for(let attempt = 0; attempt < this.config.maxAttempts; attempt++)
        {
            const angle = Math.random() * Math.PI * 2
            const distance = Math.sqrt(Math.random()) * this.island.walkRadius
            this.position.set(Math.cos(angle) * distance, 0, Math.sin(angle) * distance)

            const nearPet = this.position.distanceTo(avoid) < this.config.minPetDistance
            const nearPad = this.position.distanceTo(this.island.chargingPad.position) < 1.8
            const nearMess = this.items.some((item) => item.group.position.distanceTo(this.position) < this.config.minSpacing)
            if(!nearPet && !nearPad && !nearMess)
            {
                return this.position
            }
        }
        return null
    }

    spawn(avoid)
    {
        if(this.items.length >= this.config.max)
        {
            return
        }

        const spot = this.findSpot(avoid)
        if(spot)
        {
            this.add(spot, Math.random() < 0.5 ? 'puddle' : 'scrap')
        }
    }

    add(position, type)
    {
        const group = new THREE.Group()
        group.position.copy(position)
        group.rotation.y = Math.random() * Math.PI * 2

        // Look
        if(type === 'puddle')
        {
            // A few overlapping discs make a blobby puddle
            for(let i = 0; i < 3; i++)
            {
                const disc = new THREE.Mesh(this.geometries.puddle, this.materials.oil)
                disc.position.set((i - 1) * 0.35, 0.02 + i * 0.002, (i % 2) * 0.2 - 0.1)
                disc.scale.setScalar(0.7 + Math.random() * 0.5)
                disc.receiveShadow = true
                group.add(disc)
            }
        }
        else
        {
            for(let i = 0; i < 3; i++)
            {
                const piece = new THREE.Mesh(i === 2 ? this.geometries.plate : this.geometries.scrap, i === 1 ? this.materials.rust : this.materials.scrap)
                piece.position.set((Math.random() - 0.5) * 0.6, 0.12, (Math.random() - 0.5) * 0.6)
                piece.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3)
                piece.castShadow = true
                this.outline.add(piece)
                group.add(piece)
            }
        }

        // Generous invisible hitbox for taps
        const hitbox = new THREE.Mesh(this.geometries.hitbox, this.materials.hitbox)
        hitbox.position.y = 0.3
        group.add(hitbox)

        const item = { group, hitbox, type, wiping: false }
        hitbox.userData.mess = item
        this.items.push(item)
        this.scene.add(group)

        // Pop in
        group.scale.setScalar(0.01)
        gsap.to(group.scale, { x: 1, y: 1, z: 1, duration: 0.5, ease: 'back.out(2.5)' })
    }

    // Appends the hitboxes still tappable, without building new arrays
    collectHitboxes(targets)
    {
        for(let i = 0; i < this.items.length; i++)
        {
            if(!this.items[i].wiping)
            {
                targets.push(this.items[i].hitbox)
            }
        }
    }

    // Squash flat, then vanish
    wipe(item, delay = 0)
    {
        if(item.wiping)
        {
            return false
        }
        item.wiping = true

        gsap.killTweensOf(item.group.scale)
        gsap.timeline({ delay, onComplete: () => this.remove(item) })
            .to(item.group.scale, { x: 1.35, y: 0.25, z: 1.35, duration: 0.12, ease: 'power2.out' })
            .to(item.group.scale, { x: 0, y: 0, z: 0, duration: 0.22, ease: 'back.in(2)' })

        return true
    }

    // Sweep everything, one after another; returns the positions for effects
    wipeAll()
    {
        const wiped = []
        let delay = 0
        for(const item of this.items)
        {
            if(this.wipe(item, delay))
            {
                wiped.push({ position: item.group.position, delay })
                delay += 0.09
            }
        }
        return wiped
    }

    remove(item)
    {
        this.scene.remove(item.group)
        const index = this.items.indexOf(item)
        if(index !== - 1)
        {
            this.items.splice(index, 1)
        }
    }

    setHovered(item, hovered)
    {
        if(item.wiping)
        {
            return
        }
        gsap.to(item.group.scale, { x: hovered ? 1.12 : 1, y: hovered ? 0.85 : 1, z: hovered ? 1.12 : 1, duration: 0.2, overwrite: true })
    }

    // Clear instantly, no animation
    clearAll()
    {
        for(const item of this.items)
        {
            gsap.killTweensOf(item.group.scale)
            this.scene.remove(item.group)
        }
        this.items.length = 0
    }

    resetTimer()
    {
        this.timer = this.config.spawnInterval
    }

    update(delta, avoid)
    {
        this.timer -= delta
        if(this.timer <= 0)
        {
            this.timer = this.config.spawnInterval
            this.spawn(avoid)
        }
    }

    destroy()
    {
        this.clearAll()
        for(const name in this.geometries)
        {
            this.geometries[name].dispose()
        }
        for(const name in this.materials)
        {
            this.materials[name].dispose()
        }
    }
}
