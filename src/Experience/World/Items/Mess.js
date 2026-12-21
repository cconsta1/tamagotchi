import * as THREE from 'three'
import gsap from 'gsap'
import Experience from '../../Experience.js'
import EventEmitter from '../../Utils/EventEmitter.js'

// Spent cells: the empty battery the robot drops after each meal, plus the odd one over time.
// Each one smokes and twitches until it is wiped away
export default class Mess extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.scene = this.experience.scene
        this.config = this.experience.config.mess
        this.palette = this.experience.config.palette.mess
        this.environment = this.experience.world.environment
        this.outline = this.experience.world.outline
        this.island = this.experience.world.island
        this.particles = this.experience.world.particles

        // Setup
        this.items = []
        this.digest = [] // Sim seconds left for each meal still being digested
        this.timer = this.config.spawnInterval
        this.position = new THREE.Vector3()
        this.origin = new THREE.Vector3()

        this.setGeometries()
        this.setMaterials()
    }

    // A dark husk of the battery snack: capsule body, terminal cap and a hazard band
    setGeometries()
    {
        this.geometries = {
            body: new THREE.CapsuleGeometry(0.2, 0.4, 4, 14),
            band: new THREE.CylinderGeometry(0.215, 0.215, 0.13, 16),
            cap: new THREE.CylinderGeometry(0.09, 0.09, 0.1, 12),
            hitbox: new THREE.CylinderGeometry(0.7, 0.7, 0.6, 10)
        }
    }

    setMaterials()
    {
        this.materials = {
            body: this.environment.createToonMaterial({ color: this.palette.body }),
            band: this.environment.createToonMaterial({ color: this.palette.band }),
            cap: this.environment.createToonMaterial({ color: this.palette.cap }),
            hitbox: new THREE.MeshBasicMaterial({ visible: false })
        }
    }

    // A free spot in an arc around a centre: on the island, clear of the pad and other cells.
    // The arc is centred on heading and spreads by arc radians to each side
    findSpot(center, near, far, heading, arc)
    {
        for(let attempt = 0; attempt < this.config.maxAttempts; attempt++)
        {
            const angle = heading + (Math.random() * 2 - 1) * arc
            const distance = near + Math.sqrt(Math.random()) * (far - near)
            this.position.set(center.x + Math.sin(angle) * distance, 0, center.z + Math.cos(angle) * distance)

            let free = this.position.length() < this.island.walkRadius
                && this.position.distanceTo(this.island.chargingPad.position) > 1.8
            for(let i = 0; free && i < this.items.length; i++)
            {
                free = this.items[i].group.position.distanceTo(this.position) > this.config.minSpacing
            }
            if(free)
            {
                return this.position
            }
        }
        return null
    }

    // A meal went in, a spent cell comes out a little later
    queueDigest()
    {
        this.digest.push(this.config.digestDelay)
    }

    // Every cell comes out of the robot: it pops from its hip and lands just behind it,
    // or anywhere around it if behind is blocked. False when there is no room at all
    dropFrom(robot)
    {
        if(this.items.length >= this.config.max)
        {
            return true
        }

        const position = robot.position
        const behind = robot.rotation.y + Math.PI
        const distance = this.config.dropDistance
        const spot = this.findSpot(position, distance * 0.8, distance * 1.3, behind, 0.6)
            ?? this.findSpot(position, distance, distance * 2, behind, Math.PI)
        if(!spot)
        {
            return false
        }

        this.origin.set(position.x, position.y + this.config.launchHeight * robot.scale.y, position.z)
        this.add(spot, this.origin)
        return true
    }

    add(position, origin)
    {
        const group = new THREE.Group()
        group.position.copy(position)
        group.rotation.y = Math.random() * Math.PI * 2

        // Lying on its side, nose a little up
        const pivot = new THREE.Group()
        pivot.position.y = 0.2
        pivot.rotation.z = Math.PI * 0.5 - 0.22
        group.add(pivot)

        const parts = [
            new THREE.Mesh(this.geometries.body, this.materials.body),
            new THREE.Mesh(this.geometries.band, this.materials.band),
            new THREE.Mesh(this.geometries.cap, this.materials.cap)
        ]
        parts[1].position.y = 0.04
        parts[2].position.y = 0.45
        for(const part of parts)
        {
            part.castShadow = true
            pivot.add(part)
        }
        this.outline.add(pivot)

        // Generous invisible hitbox for taps
        const hitbox = new THREE.Mesh(this.geometries.hitbox, this.materials.hitbox)
        hitbox.position.y = 0.3
        group.add(hitbox)

        // Smoke leaves the cap end, worked out once at rest
        group.updateMatrixWorld(true)
        const capPoint = new THREE.Vector3(0, 0.5, 0).applyMatrix4(pivot.matrixWorld)

        const item = { group, pivot, hitbox, capPoint, smoke: 0.6 + Math.random() * this.config.smokeInterval, wobble: 0, frame: 0, wiping: false }
        hitbox.userData.mess = item
        this.items.push(item)
        this.scene.add(group)

        // Pop out of the robot, arc up a little, then bounce on the grass
        const { x, z } = position
        group.scale.setScalar(0.01)
        group.position.copy(origin)
        gsap.to(group.scale, { x: 1, y: 1, z: 1, duration: 0.3, ease: 'back.out(2)' })
        gsap.to(group.position, { x, z, duration: 0.6, ease: 'power1.out' })
        gsap.timeline()
            .to(group.position, { y: origin.y + this.config.launchLift, duration: 0.16, ease: 'power2.out' })
            .to(group.position, { y: 0, duration: 0.55, ease: 'bounce.out' })

        this.trigger('drop', [item])
        this.trigger('change', [this.items.length])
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
        gsap.killTweensOf(item.group.position)
        item.group.position.y = 0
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
        this.trigger('change', [this.items.length])
    }

    setHovered(item, hovered)
    {
        if(item.wiping)
        {
            return
        }
        gsap.to(item.group.scale, { x: hovered ? 1.12 : 1, y: hovered ? 0.85 : 1, z: hovered ? 1.12 : 1, duration: 0.2, overwrite: true })
    }

    // Clear instantly, no animation, and forget meals still digesting
    clearAll()
    {
        for(const item of this.items)
        {
            gsap.killTweensOf(item.group.scale)
            gsap.killTweensOf(item.group.position)
            this.scene.remove(item.group)
        }
        this.items.length = 0
        this.digest.length = 0
        this.trigger('change', [0])
    }

    resetTimer()
    {
        this.timer = this.config.spawnInterval
    }

    // Simulation time, only while the pet is out and about
    tick(delta, robot)
    {
        // Each digested meal ends in a cell behind the robot (swap-remove, no new arrays)
        // No room around it: hold the cell and try again shortly
        for(let i = this.digest.length - 1; i >= 0; i--)
        {
            this.digest[i] -= delta
            if(this.digest[i] <= 0)
            {
                if(this.dropFrom(robot))
                {
                    this.digest[i] = this.digest[this.digest.length - 1]
                    this.digest.pop()
                }
                else
                {
                    this.digest[i] = this.config.retryDelay
                }
            }
        }

        // Plus one now and then, so balance stays as it was
        this.timer -= delta
        if(this.timer <= 0)
        {
            this.timer = this.dropFrom(robot) ? this.config.spawnInterval : this.config.retryDelay
        }
    }

    // Real time, every frame: two-frame twitch and a wisp of smoke from each cell
    update(delta)
    {
        for(let i = 0; i < this.items.length; i++)
        {
            const item = this.items[i]
            if(item.wiping)
            {
                continue
            }

            item.wobble -= delta
            if(item.wobble <= 0)
            {
                item.wobble = this.config.wobbleInterval
                item.frame = 1 - item.frame
                item.pivot.rotation.x = item.frame ? 0.12 : - 0.12
            }

            item.smoke -= delta
            if(item.smoke <= 0)
            {
                item.smoke = this.config.smokeInterval
                this.particles.emit('smoke', item.capPoint, 2)
            }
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
