import * as THREE from 'three'
import gsap from 'gsap'
import Experience from '../Experience.js'
import EventEmitter from '../Utils/EventEmitter.js'

// The LCD heart, top row first; the texture holds it next to a blank frame to blink
const HEART = [
    '.........',
    '..##.##..',
    '.#######.',
    '.#######.',
    '..#####..',
    '...###...',
    '....#....',
    '.........'
]

// The capsule egg: wobbles, cracks along its zig-zag seam with each tap, then pops open
// States: idle, charging, opening, open
export default class Egg extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.scene = this.experience.scene
        this.time = this.experience.time
        this.debug = this.experience.debug
        this.camera = this.experience.camera
        this.config = this.experience.config
        this.hatchConfig = this.config.hatch
        this.palette = this.config.palette.egg
        this.environment = this.experience.world.environment
        this.outline = this.experience.world.outline
        this.particles = this.experience.world.particles
        this.pet = this.experience.world.pet

        // Setup
        this.state = 'idle'
        this.charge = 0
        this.shake = { angle: 0, squash: 0, hover: 0 }
        this.calls = [] // Pending delayed taps and open, killed on reset
        this.size = 1 // World units per egg unit, set from the robot in setSize()
        this.topPoint = new THREE.Vector3()
        this.seamPoint = new THREE.Vector3()

        // Debug
        if(this.debug.active)
        {
            this.debugFolder = this.debug.ui.addFolder('Egg')
            this.debugFolder.add({ tap: () => this.tap() }, 'tap')
            this.debugFolder.add({ autoOpen: () => this.autoOpen() }, 'autoOpen')
        }

        this.setGroups()
        this.setShell()
        this.setSeam()
        this.setScreen()
        this.setNest()
        this.setFlash()
        this.setHitbox()
        this.setSize()
    }

    // Read live, so the debug toggle works too
    get reducedMotion()
    {
        return this.camera.moments.reducedMotion
    }

    // Root drops in on reset; the pivot wobbles and squashes at the base;
    // each half flies on its own when the egg pops
    setGroups()
    {
        this.group = new THREE.Group()
        this.scene.add(this.group)

        this.pivot = new THREE.Group()
        this.group.add(this.pivot)

        this.bottom = new THREE.Group()
        this.top = new THREE.Group()
        this.top.position.y = this.hatchConfig.seamHeight // Spins around the seam, not the floor
        this.pivot.add(this.bottom, this.top)
    }

    // Egg profile from the bottom pole (t = 0) to the top pole (t = PI), fuller at the bottom
    profileY(t)
    {
        return this.hatchConfig.eggHeight * 0.5 * (1 - Math.cos(t))
    }

    profileRadius(t)
    {
        return this.hatchConfig.eggRadius * Math.sin(t) * (1 + this.hatchConfig.eggTaper * Math.cos(t))
    }

    profileT(y)
    {
        return Math.acos(THREE.MathUtils.clamp(1 - 2 * y / this.hatchConfig.eggHeight, - 1, 1))
    }

    radiusAt(y)
    {
        return this.profileRadius(this.profileT(y))
    }

    createShellGeometry(fromY, toY)
    {
        const from = this.profileT(fromY)
        const to = this.profileT(toY)
        const steps = 14
        const points = []
        for(let i = 0; i <= steps; i++)
        {
            const t = from + (to - from) * i / steps
            points.push(new THREE.Vector2(this.profileRadius(t), this.profileY(t)))
        }
        return new THREE.LatheGeometry(points, 32)
    }

    // Two lathe halves, two-tone, open at the seam so they can come apart
    setShell()
    {
        const { seamHeight, eggHeight } = this.hatchConfig

        const bottom = new THREE.Mesh(
            this.createShellGeometry(0, seamHeight),
            this.environment.createToonMaterial({ color: this.palette.bottom, side: THREE.DoubleSide })
        )
        const top = new THREE.Mesh(
            this.createShellGeometry(seamHeight, eggHeight),
            this.environment.createToonMaterial({ color: this.palette.top, side: THREE.DoubleSide })
        )
        top.position.y = - seamHeight

        for(const mesh of [bottom, top])
        {
            mesh.castShadow = true
            mesh.receiveShadow = true
        }
        this.bottom.add(bottom)
        this.top.add(top)
        this.outline.add(this.bottom)
        this.outline.add(this.top)
    }

    // Zig-zag ribbon over the seam, cut into one segment per tap so each crack lights up on its own
    setSeam()
    {
        const { taps, seamHeight, seamTeeth, seamWidth } = this.hatchConfig
        const corners = seamTeeth * 2
        const amplitude = seamWidth * 0.4
        const crack = new THREE.Color(this.palette.crack).multiplyScalar(this.config.render.glow)

        this.seam = []
        for(let segment = 0; segment < taps; segment++)
        {
            const from = Math.round(corners * segment / taps)
            const to = Math.round(corners * (segment + 1) / taps)
            const positions = []
            const indices = []

            for(let i = from; i <= to; i++)
            {
                const angle = i / corners * Math.PI * 2
                const centre = seamHeight + (i % 2 === 0 ? amplitude : - amplitude)

                // Upper then lower edge, hugging the shell
                for(let edge = 1; edge >= - 1; edge -= 2)
                {
                    const y = centre + edge * seamWidth * 0.5
                    const radius = this.radiusAt(y) + 0.012
                    positions.push(Math.sin(angle) * radius, y - seamHeight, Math.cos(angle) * radius)
                }

                if(i < to)
                {
                    const a = (i - from) * 2
                    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
                }
            }

            const geometry = new THREE.BufferGeometry()
            geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
            geometry.setIndex(indices)
            geometry.computeVertexNormals()

            const material = this.environment.createToonMaterial({
                color: this.palette.seam,
                emissive: crack,
                emissiveIntensity: 0,
                side: THREE.DoubleSide
            })
            const mesh = new THREE.Mesh(geometry, material)
            this.top.add(mesh)
            this.seam.push(material)
        }
    }

    // A tiny dark LCD on the front with a blinking pixel heart, bent to the shell's curve
    setScreen()
    {
        const width = HEART[0].length
        const height = HEART.length
        const background = this.hexToBytes(this.palette.screen)
        const heart = this.hexToBytes(this.palette.heart)

        const data = new Uint8Array(width * 2 * height * 4)
        for(let row = 0; row < height; row++)
        {
            for(let column = 0; column < width * 2; column++)
            {
                const lit = column < width && HEART[row][column] === '#'
                const color = lit ? heart : background
                const index = ((height - 1 - row) * width * 2 + column) * 4
                data[index] = color[0]
                data[index + 1] = color[1]
                data[index + 2] = color[2]
                data[index + 3] = 255
            }
        }

        this.screenTexture = new THREE.DataTexture(data, width * 2, height, THREE.RGBAFormat)
        this.screenTexture.colorSpace = THREE.SRGBColorSpace
        this.screenTexture.minFilter = THREE.NearestFilter
        this.screenTexture.magFilter = THREE.NearestFilter
        this.screenTexture.generateMipmaps = false
        this.screenTexture.repeat.x = 0.5
        this.screenTexture.needsUpdate = true

        const y = this.hatchConfig.screenHeight
        const radius = this.radiusAt(y)
        const slope = (this.radiusAt(y + 0.02) - this.radiusAt(y - 0.02)) / 0.04

        const geometry = new THREE.PlaneGeometry(0.32, 0.32 * height / width, 6, 1)
        const position = geometry.attributes.position
        for(let i = 0; i < position.count; i++)
        {
            const x = position.getX(i)
            position.setZ(i, - x * x / (2 * radius))
        }

        this.screen = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: this.screenTexture }))
        this.screen.position.set(0, y - this.hatchConfig.seamHeight, radius + 0.015)
        this.screen.rotation.x = Math.atan(slope)
        this.top.add(this.screen)
    }

    // sRGB bytes straight from the palette, without colour management
    hexToBytes(hex)
    {
        const value = parseInt(hex.slice(1), 16)
        return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
    }

    // The egg rests in a little ring so it doesn't look dropped on the grass
    setNest()
    {
        const { nestRadius, nestTube } = this.hatchConfig
        this.nest = new THREE.Mesh(
            new THREE.TorusGeometry(nestRadius, nestTube, 8, 28),
            this.environment.createToonMaterial({ color: this.palette.nest })
        )
        this.nest.rotation.x = - Math.PI * 0.5
        this.nest.position.y = nestTube * 0.6
        this.nest.castShadow = true
        this.nest.receiveShadow = true
        this.outline.add(this.nest)
        this.group.add(this.nest)
    }

    // Short bright burst when the egg pops: an additive sprite that blooms, not a light,
    // so no material pays for an extra light every frame
    setFlash()
    {
        const size = 64
        const data = new Uint8Array(size * size * 4)
        for(let y = 0; y < size; y++)
        {
            for(let x = 0; x < size; x++)
            {
                const distance = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2)
                const value = Math.round(Math.pow(Math.max(0, 1 - distance), 2) * 255)
                data.fill(value, (y * size + x) * 4, (y * size + x) * 4 + 4)
            }
        }
        const alphaMap = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
        alphaMap.minFilter = THREE.LinearFilter
        alphaMap.magFilter = THREE.LinearFilter
        alphaMap.needsUpdate = true

        this.flash = new THREE.Sprite(new THREE.SpriteMaterial({
            color: new THREE.Color(this.config.palette.flash).multiplyScalar(this.config.render.glow),
            alphaMap,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        }))
        this.flash.visible = false
        this.scene.add(this.flash)
    }

    setHitbox()
    {
        const height = this.hatchConfig.eggHeight + 0.2
        this.hitbox = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, height, 10), new THREE.MeshBasicMaterial({ visible: false }))
        this.hitbox.position.y = height * 0.5
        this.pivot.add(this.hitbox)
        this.hitboxList = [this.hitbox]
    }

    // The egg is modelled in its own units and scaled as one group, so the shell, seam, LCD,
    // nest, hitbox and the flying halves all stay in proportion. It is sized from the robot's
    // measured height so the baby plausibly fits inside
    setSize()
    {
        this.applySize()

        if(this.debug.active)
        {
            this.debugFolder.add(this.hatchConfig, 'eggToRobot').min(0.8).max(2).step(0.01).name('scale × robot').onChange(() => this.applySize())
        }
    }

    applySize()
    {
        const { eggHeight, seamHeight, eggToRobot } = this.hatchConfig
        const babyHeight = this.pet.height * this.config.stages[0].scale
        this.size = eggToRobot * babyHeight / eggHeight

        // Points in world units, for particles and the hatch hearts
        this.topPoint.set(0, eggHeight * this.size, 0)
        this.seamPoint.set(0, seamHeight * this.size, 0)
        this.flash.position.copy(this.seamPoint)
        this.flash.scale.setScalar(this.hatchConfig.flashSize * this.size)

        // Leave the scale alone mid-hatch, where the reduced motion fade owns it
        if(this.isTappable())
        {
            this.group.scale.setScalar(this.size)
        }
    }

    isTappable()
    {
        return this.state === 'idle' || this.state === 'charging'
    }

    // Each tap shakes harder and lights one more crack, the last one pops the egg
    tap()
    {
        const taps = this.hatchConfig.taps
        if(!this.isTappable() || this.charge >= taps)
        {
            return false
        }

        this.state = 'charging'
        this.charge++
        const strength = this.charge / taps

        // The next stretch of seam cracks open and glows
        gsap.to(this.seam[this.charge - 1], { emissiveIntensity: 1, duration: 0.15, ease: 'power2.out' })

        // Shake and squash: a few decaying swings, stronger with each tap
        if(!this.reducedMotion)
        {
            gsap.killTweensOf(this.shake)
            const amplitude = 0.06 + strength * 0.16
            gsap.timeline()
                .to(this.shake, { angle: amplitude, squash: 0.12 * strength, duration: 0.06, ease: 'power2.out' })
                .to(this.shake, { angle: - amplitude * 0.8, duration: 0.09, ease: 'sine.inOut' })
                .to(this.shake, { angle: amplitude * 0.5, duration: 0.09, ease: 'sine.inOut' })
                .to(this.shake, { angle: 0, squash: 0, duration: 0.35, ease: 'elastic.out(1, 0.4)' })
        }

        // Bigger egg, wider puffs: spread and count follow the egg size
        this.particles.emit('sparkles', this.seamPoint, Math.round((4 + this.charge * 3) * this.size), this.size)
        if(this.charge >= 2)
        {
            this.particles.emit('smoke', this.seamPoint, Math.round(4 * this.charge * this.size), this.size)
        }
        this.trigger('charge', [this.charge, taps])

        // A held breath before it pops
        if(this.charge >= taps)
        {
            this.calls.push(gsap.delayedCall(this.hatchConfig.popHold, () =>
            {
                this.open()
            }))
        }

        return true
    }

    // The 'Deploy egg' button: the same taps, played for you
    autoOpen()
    {
        if(!this.isTappable())
        {
            return false
        }

        const remaining = this.hatchConfig.taps - this.charge
        for(let i = 0; i < remaining; i++)
        {
            this.calls.push(gsap.delayedCall(i * this.hatchConfig.autoTapInterval, () =>
            {
                this.tap()
            }))
        }
        return true
    }

    // Pop: flash, the top flies off spinning, the bottom sinks into the nest
    open()
    {
        this.state = 'opening'
        this.trigger('open')

        // Reduced motion: no flash or flight, the egg just fades out while the robot fades in
        if(this.reducedMotion)
        {
            gsap.to(this.group.scale, { x: 0, y: 0, z: 0, duration: 0.6, ease: 'sine.inOut', onComplete: () => this.finish() })
            return
        }

        this.flash.visible = true
        gsap.timeline({ onComplete: () => this.hideFlash() })
            .to(this.flash.material, { opacity: 1, duration: 0.08, ease: 'power2.out' })
            .to(this.flash.material, { opacity: 0, duration: 0.7, ease: 'power2.in' })

        const seamHeight = this.hatchConfig.seamHeight
        gsap.to(this.top.position, { x: 1.4, y: seamHeight + 3, duration: 0.8, ease: 'power2.out' })
        gsap.to(this.top.rotation, { x: 0.8, z: - Math.PI * 1.5, duration: 0.8, ease: 'power1.out' })
        gsap.to(this.top.scale, { x: 0, y: 0, z: 0, duration: 0.3, delay: 0.6, ease: 'back.in(2)' })

        gsap.to(this.bottom.position, { y: - 0.9, duration: 0.6, delay: 0.25, ease: 'power2.in' })
        gsap.to(this.bottom.scale, { x: 0.5, y: 0.5, z: 0.5, duration: 0.6, delay: 0.25, ease: 'power2.in' })
        gsap.to(this.nest.scale, { x: 0, y: 0, z: 0, duration: 0.4, delay: 0.6, ease: 'back.in(2)', onComplete: () => this.finish() })

        this.particles.emit('confetti', this.topPoint, 90, this.size)
        this.particles.emit('sparkles', this.seamPoint, Math.round(30 * this.size), this.size)
        this.particles.emit('smoke', this.seamPoint, Math.round(10 * this.size), this.size)
    }

    hideFlash()
    {
        this.flash.material.opacity = 0
        this.flash.visible = false
    }

    finish()
    {
        this.state = 'open'
        this.group.visible = false
        this.trigger('hatched')
    }

    // Already hatched in a previous visit
    skip()
    {
        this.state = 'open'
        this.group.visible = false
    }

    // Bring a fresh egg back
    reset()
    {
        for(const call of this.calls)
        {
            call.kill()
        }
        this.calls.length = 0
        for(const target of [this.shake, this.group.position, this.group.scale, this.top.position, this.top.rotation, this.top.scale, this.bottom.position, this.bottom.scale, this.nest.scale, this.flash.material, ...this.seam])
        {
            gsap.killTweensOf(target)
        }
        this.hideFlash()

        this.state = 'idle'
        this.charge = 0
        this.shake.angle = 0
        this.shake.squash = 0
        this.top.position.set(0, this.hatchConfig.seamHeight, 0)
        this.top.rotation.set(0, 0, 0)
        this.top.scale.setScalar(1)
        this.bottom.position.set(0, 0, 0)
        this.bottom.scale.setScalar(1)
        this.nest.scale.setScalar(1)
        for(const material of this.seam)
        {
            material.emissiveIntensity = 0
        }
        this.group.scale.setScalar(this.size)
        this.group.visible = true

        // Drop in from above
        if(this.reducedMotion)
        {
            this.group.position.y = 0
            return
        }
        this.group.position.y = 6
        gsap.to(this.group.position, { y: 0, duration: 0.9, ease: 'bounce.out' })
    }

    setHovered(hovered)
    {
        gsap.to(this.shake, { hover: hovered ? 1 : 0, duration: 0.2, overwrite: 'auto' })
    }

    update()
    {
        if(!this.group.visible)
        {
            return
        }

        // Idle wobble, impatient once cracked, plus shake and squash
        const elapsed = this.time.elapsed * 0.001
        const waiting = this.state === 'idle' || this.state === 'charging'
        const restless = waiting && !this.reducedMotion ? 1 + this.charge * 0.8 : 0
        const wobble = Math.sin(elapsed * (2.2 + this.charge)) * 0.025 * restless
        const squash = this.shake.squash + this.shake.hover * 0.05 + Math.max(0, Math.sin(elapsed * 4.4)) * 0.015 * restless

        this.pivot.rotation.z = wobble + this.shake.angle
        this.pivot.rotation.x = Math.cos(elapsed * 1.7) * 0.012 * restless
        this.pivot.scale.set(1 + squash * 0.6, 1 - squash, 1 + squash * 0.6)

        // The LCD heart blinks, faster as it gets ready to hatch
        const rate = 2 + this.charge * 3
        this.screenTexture.offset.x = Math.floor(elapsed * rate) % 2 === 0 ? 0 : 0.5
    }
}
