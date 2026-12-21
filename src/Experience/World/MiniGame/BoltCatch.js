import * as THREE from 'three'
import gsap from 'gsap'
import Experience from '../../Experience.js'
import EventEmitter from '../../Utils/EventEmitter.js'

const POOL = { bolt: 14, gear: 6 }
const GROUND_Y = 0.25
const GRAVITY = 26

// Bolt Catch: catch falling bolts, dodge rusty gears, for one short round
// One instance per round, destroy() removes everything it made
// Phases: intro (countdown), play, outro, done
// Events: countdown [n], hud [hud], catch [combo, multiplier], hit, miss, end [result]
export default class BoltCatch extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.scene = this.experience.scene
        this.sizes = this.experience.sizes
        this.camera = this.experience.camera
        this.pointer = this.experience.pointer
        this.config = this.experience.config.miniGame
        this.palette = this.experience.config.palette.miniGame
        this.environment = this.experience.world.environment
        this.particles = this.experience.world.particles
        this.pet = this.experience.world.pet

        // Setup
        this.phase = 'intro'
        this.clock = 0 // Seconds in the current phase
        this.lastCountdown = null
        this.score = 0
        this.combo = 0
        this.bestCombo = 0
        this.caught = 0
        this.missed = 0
        this.hits = 0
        this.stun = 0
        this.steer = 0
        this.inputMode = 'pointer'
        this.targetX = 0
        this.velocity = 0
        this.running = false
        this.dustTimer = 0
        this.spawnTimer = 0.3
        this.lastBoltX = 0
        this.point = new THREE.Vector3()

        // One object reused for every HUD update
        this.hud = { score: 0, combo: 0, multiplier: 1, timeLeft: this.config.duration, progress: 0 }
        this.hudArgs = [this.hud]

        this.setLane()
        this.setGeometries()
        this.setMaterials()
        this.setPool()
        this.setPointer()
        this.setPet()
    }

    // The lane fits the screen: narrower on portrait phones
    setLane()
    {
        this.updateLane = () =>
        {
            const position = this.config.camera.position
            const distance = position[2] - this.config.laneZ
            const halfHeight = Math.tan(THREE.MathUtils.degToRad(this.camera.instance.fov * 0.5)) * distance
            const halfWidth = halfHeight * this.sizes.width / this.sizes.height
            this.lane = THREE.MathUtils.clamp(halfWidth * 0.82 - 0.4, 2.2, this.config.lane)
        }
        this.updateLane()

        this.sizes.on('resize.boltCatch', this.updateLane)
    }

    setGeometries()
    {
        this.geometries = {}

        // Lightning bolt, chunky with a soft bevel
        const bolt = new THREE.Shape()
        bolt.moveTo(0.06, 0.32)
        bolt.lineTo(- 0.16, - 0.02)
        bolt.lineTo(- 0.01, - 0.02)
        bolt.lineTo(- 0.08, - 0.32)
        bolt.lineTo(0.17, 0.06)
        bolt.lineTo(0.02, 0.06)
        bolt.closePath()
        this.geometries.bolt = new THREE.ExtrudeGeometry(bolt, { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 })
        this.geometries.bolt.center()
        this.geometries.bolt.scale(1.9, 1.9, 1.9)

        // Gear: teeth around a ring with a hole
        const gear = new THREE.Shape()
        const teeth = 8
        const outer = 0.46
        const inner = 0.35
        for(let i = 0; i < teeth * 4; i++)
        {
            const angle = (i / (teeth * 4)) * Math.PI * 2
            const radius = (i % 4 === 1 || i % 4 === 2) ? outer : inner
            const x = Math.cos(angle) * radius
            const y = Math.sin(angle) * radius
            if(i === 0)
            {
                gear.moveTo(x, y)
            }
            else
            {
                gear.lineTo(x, y)
            }
        }
        gear.closePath()
        const hole = new THREE.Path()
        hole.absarc(0, 0, 0.13, 0, Math.PI * 2, true)
        gear.holes.push(hole)
        this.geometries.gear = new THREE.ExtrudeGeometry(gear, { depth: 0.16, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 })
        this.geometries.gear.center()
    }

    setMaterials()
    {
        this.materials = {
            // Bright enough to bloom
            bolt: new THREE.MeshBasicMaterial({ color: new THREE.Color(this.palette.bolt).multiplyScalar(this.experience.config.render.glow) }),
            gear: this.environment.createToonMaterial({ color: this.palette.gear })
        }
    }

    // Every falling thing exists from the start and is reused
    setPool()
    {
        this.group = new THREE.Group()
        this.scene.add(this.group)

        this.items = []
        for(const kind in POOL)
        {
            for(let i = 0; i < POOL[kind]; i++)
            {
                const mesh = new THREE.Mesh(this.geometries[kind], this.materials[kind])
                mesh.visible = false
                mesh.castShadow = true
                this.group.add(mesh)
                this.items.push({ kind, mesh, active: false, knocked: false, vx: 0, vy: 0, spin: 0 })
            }
        }
    }

    // The pointer steers on the plane at the robot's waist
    setPointer()
    {
        this.onPointer = () =>
        {
            this.inputMode = 'pointer'
        }
        this.pointer.on('move.boltCatch', this.onPointer)
        this.pointer.on('down.boltCatch', this.onPointer)
    }

    setPet()
    {
        this.pet.setControlled(true)
        this.pet.fadeToAction('Running')
        this.running = true
        this.targetX = 0
    }

    // -1, 0 or 1 from the arrow keys
    setSteer(axis)
    {
        if(axis !== 0 && this.inputMode !== 'keys')
        {
            this.inputMode = 'keys'
            this.targetX = this.pet.model.position.x
        }
        this.steer = axis
    }

    /**
     * Round
     */
    update(delta)
    {
        this.clock += delta

        if(this.phase === 'intro')
        {
            this.updateCountdown()
            this.updatePet(delta, false)
        }
        else if(this.phase === 'play')
        {
            this.updateSpawn(delta)
            this.updatePet(delta, true)
            this.updateItems(delta)
            this.updateHud()

            if(this.clock >= this.config.duration)
            {
                this.endRound()
            }
        }
        else if(this.phase === 'outro')
        {
            this.updatePet(delta, false)
            this.updateItems(delta)

            if(this.clock >= 1.1)
            {
                this.phase = 'done'
                this.trigger('end', [{
                    score: this.score,
                    caught: this.caught,
                    missed: this.missed,
                    hits: this.hits,
                    bestCombo: this.bestCombo
                }])
            }
        }
    }

    // 3, 2, 1 while the camera settles, then go
    updateCountdown()
    {
        const config = this.config
        const count = Math.max(0, config.countdown - Math.floor(this.clock / config.countdownStep))

        if(count !== this.lastCountdown)
        {
            this.lastCountdown = count
            this.trigger('countdown', [count])
        }

        if(count === 0)
        {
            this.phase = 'play'
            this.clock = 0
            this.updateHud(true)
        }
    }

    updateSpawn(delta)
    {
        this.spawnTimer -= delta
        if(this.spawnTimer > 0)
        {
            return
        }

        // Faster and nastier as the round goes on
        const config = this.config
        const progress = Math.min(1, this.clock / config.duration)
        const lerp = THREE.MathUtils.lerp
        this.spawnTimer = lerp(config.spawnInterval[0], config.spawnInterval[1], progress) * (0.8 + Math.random() * 0.4)

        const kind = Math.random() < lerp(config.gearChance[0], config.gearChance[1], progress) ? 'gear' : 'bolt'
        let item = null
        for(let i = 0; i < this.items.length && !item; i++)
        {
            if(!this.items[i].active && this.items[i].kind === kind)
            {
                item = this.items[i]
            }
        }
        if(!item)
        {
            return
        }

        // Bolts stay within a dash of the last one, gears avoid sitting right above it
        let x = (Math.random() * 2 - 1) * this.lane
        if(kind === 'bolt')
        {
            x = THREE.MathUtils.clamp(x, this.lastBoltX - this.lane, this.lastBoltX + this.lane)
            this.lastBoltX = x
        }
        else if(Math.abs(x - this.lastBoltX) < 1.3)
        {
            x = THREE.MathUtils.clamp(this.lastBoltX + (x < this.lastBoltX ? - 1.6 : 1.6), - this.lane, this.lane)
        }

        item.active = true
        item.knocked = false
        item.vx = 0
        item.vy = - lerp(config.fallSpeed[0], config.fallSpeed[1], progress) * (0.9 + Math.random() * 0.2)
        item.spin = (Math.random() < 0.5 ? - 1 : 1) * (kind === 'gear' ? 3 + Math.random() * 2 : 1 + Math.random() * 1.5)
        item.mesh.visible = true
        item.mesh.scale.setScalar(1)
        item.mesh.position.set(x, this.config.dropHeight, this.config.laneZ)
        item.mesh.rotation.set(0, (Math.random() - 0.5) * 0.8, Math.random() * Math.PI * 2)
    }

    // Slide along the lane toward the pointer or the keys, leaning into the run
    updatePet(delta, canMove)
    {
        const config = this.config
        const position = this.pet.model.position

        // Into the lane
        position.z += (config.laneZ - position.z) * (1 - Math.exp(- 6 * delta))

        if(this.stun > 0)
        {
            this.stun -= delta
        }
        else if(canMove && this.inputMode === 'keys')
        {
            this.targetX = THREE.MathUtils.clamp(this.targetX + this.steer * config.moveSpeed * delta, - this.lane, this.lane)
        }
        else if(canMove && this.pointer.getGroundPoint(this.point, 1))
        {
            this.targetX = THREE.MathUtils.clamp(this.point.x, - this.lane, this.lane)
        }

        // Follow, with a top speed
        const target = this.stun > 0 ? position.x : this.targetX
        const maxStep = config.moveSpeed * delta
        const step = THREE.MathUtils.clamp((target - position.x) * (1 - Math.exp(- config.followSharpness * delta)), - maxStep, maxStep)
        position.x += step
        this.velocity = delta > 0 ? step / delta : 0

        // Face the camera, lean toward the run
        const lean = THREE.MathUtils.clamp(this.velocity * 0.09, - 1.1, 1.1)
        this.pet.model.rotation.y += (lean - this.pet.model.rotation.y) * (1 - Math.exp(- 10 * delta))

        // Run or stand, with a little hysteresis so it does not flicker
        const speed = Math.abs(this.velocity)
        if(!this.running && speed > 1.2)
        {
            this.running = true
            this.pet.fadeToAction('Running', 0.2)
        }
        else if(this.running && speed < 0.4 && this.phase !== 'intro')
        {
            this.running = false
            this.pet.fadeToAction('Idle', 0.3)
        }

        // Dust at the feet
        this.dustTimer -= delta
        if(this.running && this.dustTimer <= 0)
        {
            this.dustTimer = 0.12
            this.particles.emit('dust', position, 1)
        }
    }

    updateItems(delta)
    {
        const scale = this.pet.baseScale
        const catchY = this.config.catchHeight * scale
        const radius = this.config.catchRadius * Math.max(1, 0.6 + scale * 0.6)
        const petX = this.pet.model.position.x

        for(const item of this.items)
        {
            if(!item.active)
            {
                continue
            }

            const mesh = item.mesh
            const previousY = mesh.position.y

            // Knocked items fly off with gravity, falling ones drop straight
            if(item.knocked)
            {
                item.vy -= GRAVITY * delta
                mesh.position.x += item.vx * delta
            }
            // Spin facing the camera, tumble once knocked
            mesh.position.y += item.vy * delta
            mesh.rotation.z += item.spin * delta
            if(item.knocked)
            {
                mesh.rotation.x += item.spin * 2 * delta
            }

            if(item.knocked)
            {
                if(mesh.position.y < - 3)
                {
                    this.deactivate(item)
                }
                continue
            }

            // Crossing the catch line right above the robot
            if(this.phase === 'play' && previousY >= catchY && mesh.position.y < catchY && Math.abs(mesh.position.x - petX) < radius)
            {
                if(item.kind === 'bolt')
                {
                    this.catchBolt(item)
                }
                else
                {
                    this.hitGear(item)
                }
                continue
            }

            if(mesh.position.y <= GROUND_Y)
            {
                this.land(item)
            }
        }
    }

    catchBolt(item)
    {
        const config = this.config
        this.combo++
        this.caught++
        this.bestCombo = Math.max(this.bestCombo, this.combo)

        const multiplier = Math.min(config.maxMultiplier, 1 + Math.floor(this.combo / config.comboStep))
        this.score += config.points * multiplier

        this.particles.emit('bolts', item.mesh.position, 3)
        this.particles.emit('sparkles', item.mesh.position, 6 + multiplier * 2)
        this.pet.boop()
        this.deactivate(item)

        this.updateHud(true)
        this.trigger('catch', [this.combo, multiplier])
    }

    // Bonk: lose the combo and some points, freeze for a moment, the gear flies off
    hitGear(item)
    {
        this.combo = 0
        this.hits++
        this.score = Math.max(0, this.score - this.config.gearPenalty)
        this.stun = this.config.stun

        item.knocked = true
        item.vx = (item.mesh.position.x >= this.pet.model.position.x ? 1 : - 1) * 5
        item.vy = 7
        this.particles.emit('dust', item.mesh.position, 10)
        this.pet.boop()

        this.updateHud(true)
        this.trigger('hit')
    }

    // Reached the grass: a missed bolt breaks the combo
    land(item)
    {
        this.particles.emit('dust', item.mesh.position, item.kind === 'bolt' ? 4 : 6)
        this.deactivate(item)

        if(item.kind === 'bolt' && this.phase === 'play')
        {
            this.combo = 0
            this.missed++
            this.updateHud(true)
            this.trigger('miss')
        }
    }

    deactivate(item)
    {
        item.active = false
        item.knocked = false
        item.mesh.visible = false
    }

    // Time is up: everything still falling pops away
    endRound()
    {
        this.phase = 'outro'
        this.clock = 0
        this.hud.timeLeft = 0
        this.hud.progress = 1
        this.trigger('hud', this.hudArgs)

        for(const item of this.items)
        {
            if(item.active && !item.knocked)
            {
                item.knocked = true
                item.vx = 0
                item.vy = 0
                this.particles.emit('sparkles', item.mesh.position, 3)
                gsap.to(item.mesh.scale, {
                    x: 0,
                    y: 0,
                    z: 0,
                    duration: 0.25,
                    ease: 'back.in(2)',
                    onComplete: () =>
                    {
                        this.deactivate(item)
                    }
                })
            }
        }
    }

    // Score and combo on change, the timer once per frame
    updateHud(force = false)
    {
        const hud = this.hud
        const config = this.config
        const timeLeft = Math.max(0, Math.ceil(config.duration - this.clock))
        const progress = Math.min(1, this.clock / config.duration)

        if(!force && Math.abs(progress - hud.progress) < 0.002)
        {
            return
        }

        hud.score = this.score
        hud.combo = this.combo
        hud.multiplier = Math.min(config.maxMultiplier, 1 + Math.floor(this.combo / config.comboStep))
        hud.timeLeft = timeLeft
        hud.progress = progress
        this.trigger('hud', this.hudArgs)
    }

    // The lowest falling bolt, for the robot's eyes
    getLookPoint(target)
    {
        let lowest = null
        for(const item of this.items)
        {
            if(item.active && !item.knocked && item.kind === 'bolt' && (!lowest || item.mesh.position.y < lowest.mesh.position.y))
            {
                lowest = item
            }
        }

        if(!lowest)
        {
            return false
        }

        target.copy(lowest.mesh.position)
        return true
    }

    destroy()
    {
        this.pointer.off('move.boltCatch')
        this.pointer.off('down.boltCatch')
        this.sizes.off('resize.boltCatch')

        for(const item of this.items)
        {
            gsap.killTweensOf(item.mesh.scale)
        }

        this.scene.remove(this.group)
        for(const name in this.geometries)
        {
            this.geometries[name].dispose()
        }
        for(const name in this.materials)
        {
            this.materials[name].dispose()
        }

        this.pet.setControlled(false)
    }
}
