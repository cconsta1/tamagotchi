import * as THREE from 'three'
import Experience from '../../Experience.js'

// Atlas cells, drawn once on a canvas: 4 columns, 2 rows
const CELLS = { heart: 0, sparkle: 1, dust: 2, confetti: 3, z: 4, bolt: 5, ring: 6, dot: 7 }

// Presets: how each kind of particle is born and moves, colours are swatch names
const PRESETS = {
    hearts: {
        cell: CELLS.heart, colors: ['pink', 'peach'], brightness: 1.4,
        size: [0.6, 0.9], life: [1.1, 1.6], speed: [0.6, 1.2], spread: 0.5, up: 1.6,
        gravity: - 0.6, drag: 1.2, spin: 0.6, offset: 0.3
    },
    sparkles: {
        cell: CELLS.sparkle, colors: ['cream', 'aqua'], brightness: 3,
        size: [0.35, 0.7], life: [0.5, 0.9], speed: [1.5, 3], spread: 1, up: 0.8,
        gravity: 0.5, drag: 3, spin: 4, offset: 0.2
    },
    dust: {
        cell: CELLS.dust, colors: ['sand', 'cream'], brightness: 1,
        size: [0.45, 0.8], life: [0.4, 0.7], speed: [0.3, 0.8], spread: 1, up: 0.25,
        gravity: - 0.2, drag: 3, spin: 0, offset: 0.15, grow: 1.6
    },
    confetti: {
        cell: CELLS.confetti, colors: ['pink', 'lilac', 'mint', 'peach', 'aqua'], brightness: 1.3,
        size: [0.3, 0.45], life: [1.6, 2.4], speed: [3, 6], spread: 0.9, up: 1.4,
        gravity: 7, drag: 1.6, spin: 9, offset: 0.2
    },
    zzz: {
        cell: CELLS.z, colors: ['lilac', 'cream'], brightness: 1.6,
        size: [0.6, 0.85], life: [1.8, 2.4], speed: [0.2, 0.35], spread: 0.3, up: 1,
        gravity: - 0.25, drag: 0.4, spin: 0.4, offset: 0.1, grow: 1.3, sway: 0.6
    },
    bolts: {
        cell: CELLS.bolt, colors: ['cream', 'aqua'], brightness: 2.6,
        size: [0.5, 0.75], life: [0.6, 0.9], speed: [1.5, 2.5], spread: 1, up: 1,
        gravity: 2, drag: 2, spin: 3, offset: 0.2
    },
    smoke: {
        cell: CELLS.dust, colors: ['lilac', 'cream'], brightness: 0.9,
        size: [0.25, 0.4], life: [0.9, 1.3], speed: [0.1, 0.3], spread: 0.4, up: 1,
        gravity: - 0.6, drag: 1, spin: 0, offset: 0.05, grow: 2.2, sway: 0.3
    }
}

// One pooled Points system for every effect: no allocation after setup
export default class Particles
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.sizes = this.experience.sizes
        this.debug = this.experience.debug

        // Setup
        this.count = 512
        this.cursor = 0
        this.presets = PRESETS
        this.swatch = this.experience.config.palette.swatch
        this.color = new THREE.Color()

        this.setData()
        this.setGeometry()
        this.setTexture()
        this.setMaterial()
        this.setPoints()
        this.setDebug()
    }

    // Per particle simulation state, all in flat typed arrays
    setData()
    {
        this.data = {
            velocity: new Float32Array(this.count * 3),
            life: new Float32Array(this.count),
            maxLife: new Float32Array(this.count),
            baseSize: new Float32Array(this.count),
            gravity: new Float32Array(this.count),
            drag: new Float32Array(this.count),
            spin: new Float32Array(this.count),
            grow: new Float32Array(this.count),
            sway: new Float32Array(this.count),
            seed: new Float32Array(this.count)
        }
    }

    setGeometry()
    {
        this.geometry = new THREE.BufferGeometry()

        this.attributes = {
            position: new THREE.BufferAttribute(new Float32Array(this.count * 3), 3),
            color: new THREE.BufferAttribute(new Float32Array(this.count * 3), 3),
            size: new THREE.BufferAttribute(new Float32Array(this.count), 1),
            alpha: new THREE.BufferAttribute(new Float32Array(this.count), 1),
            rotation: new THREE.BufferAttribute(new Float32Array(this.count), 1),
            cell: new THREE.BufferAttribute(new Float32Array(this.count), 1)
        }

        for(const name in this.attributes)
        {
            this.attributes[name].setUsage(THREE.DynamicDrawUsage)
            this.geometry.setAttribute(name, this.attributes[name])
        }

        // Particles roam the whole island, skip culling
        this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100)
    }

    // White shapes on a transparent canvas, tinted per particle
    // An OffscreenCanvas keeps this world class off the DOM
    setTexture()
    {
        const cell = 64
        const canvas = new OffscreenCanvas(cell * 4, cell * 2)
        const context = canvas.getContext('2d')
        context.fillStyle = '#ffffff'
        context.strokeStyle = '#ffffff'

        const at = (index, draw) =>
        {
            context.save()
            context.translate((index % 4) * cell + cell / 2, Math.floor(index / 4) * cell + cell / 2)
            draw()
            context.restore()
        }

        // Heart
        at(CELLS.heart, () =>
        {
            context.beginPath()
            context.moveTo(0, 20)
            context.bezierCurveTo(- 34, - 4, - 18, - 30, 0, - 12)
            context.bezierCurveTo(18, - 30, 34, - 4, 0, 20)
            context.fill()
        })

        // Four point sparkle
        at(CELLS.sparkle, () =>
        {
            context.beginPath()
            for(let i = 0; i < 8; i++)
            {
                const radius = i % 2 === 0 ? 28 : 6
                const angle = i * Math.PI / 4 - Math.PI / 2
                context.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius)
            }
            context.closePath()
            context.fill()
        })

        // Soft dust puff
        at(CELLS.dust, () =>
        {
            const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 28)
            gradient.addColorStop(0, 'rgba(255, 255, 255, 1)')
            gradient.addColorStop(1, 'rgba(255, 255, 255, 0)')
            context.fillStyle = gradient
            context.fillRect(- 32, - 32, 64, 64)
        })

        // Confetti strip
        at(CELLS.confetti, () =>
        {
            context.fillRect(- 10, - 22, 20, 44)
        })

        // Z
        at(CELLS.z, () =>
        {
            context.lineWidth = 9
            context.lineJoin = 'round'
            context.lineCap = 'round'
            context.beginPath()
            context.moveTo(- 16, - 18)
            context.lineTo(16, - 18)
            context.lineTo(- 16, 18)
            context.lineTo(16, 18)
            context.stroke()
        })

        // Bolt
        at(CELLS.bolt, () =>
        {
            context.beginPath()
            context.moveTo(6, - 28)
            context.lineTo(- 16, 4)
            context.lineTo(- 2, 4)
            context.lineTo(- 8, 28)
            context.lineTo(16, - 6)
            context.lineTo(2, - 6)
            context.closePath()
            context.fill()
        })

        // Ring
        at(CELLS.ring, () =>
        {
            context.lineWidth = 6
            context.beginPath()
            context.arc(0, 0, 22, 0, Math.PI * 2)
            context.stroke()
        })

        // Dot
        at(CELLS.dot, () =>
        {
            context.beginPath()
            context.arc(0, 0, 20, 0, Math.PI * 2)
            context.fill()
        })

        this.texture = new THREE.CanvasTexture(canvas)
        this.texture.generateMipmaps = false
        this.texture.minFilter = THREE.LinearFilter
    }

    setMaterial()
    {
        this.material = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            uniforms:
            {
                uAtlas: { value: this.texture },
                uScale: { value: this.sizes.height * this.sizes.pixelRatio * 0.5 }
            },
            vertexShader: `
                uniform float uScale;

                attribute vec3 color;
                attribute float size;
                attribute float alpha;
                attribute float rotation;
                attribute float cell;

                varying vec3 vColor;
                varying float vAlpha;
                varying float vRotation;
                varying float vCell;

                void main()
                {
                    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                    gl_Position = projectionMatrix * mvPosition;
                    gl_PointSize = size * uScale * projectionMatrix[1][1] / - mvPosition.z;

                    vColor = color;
                    vAlpha = alpha;
                    vRotation = rotation;
                    vCell = cell;
                }
            `,
            fragmentShader: `
                uniform sampler2D uAtlas;

                varying vec3 vColor;
                varying float vAlpha;
                varying float vRotation;
                varying float vCell;

                void main()
                {
                    // Spin the sprite around its centre, flip y to match the canvas
                    vec2 uv = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y) - 0.5;
                    float s = sin(vRotation);
                    float c = cos(vRotation);
                    uv = mat2(c, - s, s, c) * uv * 1.25 + 0.5;
                    if(uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;

                    // Pick the atlas cell
                    vec2 cellOffset = vec2(mod(vCell, 4.0), 1.0 - floor(vCell / 4.0));
                    float mask = texture2D(uAtlas, (uv + cellOffset) / vec2(4.0, 2.0)).a;
                    if(mask * vAlpha < 0.01) discard;

                    gl_FragColor = vec4(vColor, mask * vAlpha);
                }
            `
        })
    }

    setPoints()
    {
        this.points = new THREE.Points(this.geometry, this.material)
        this.points.renderOrder = 2
        this.points.frustumCulled = false
        this.scene.add(this.points)
    }

    setDebug()
    {
        if(this.debug.active)
        {
            this.debugFolder = this.debug.ui.addFolder('Particles')
            for(const name in this.presets)
            {
                this.debugFolder.add({ [name]: () => this.emit(name, { x: 0, y: 1.5, z: 0 }, 24) }, name)
            }
        }
    }

    // Spawn count particles of a preset at a position, reusing the oldest slots
    // Spread widens the scatter and outward speed for bigger emitters, like the egg
    emit(name, position, count = 12, spread = 1)
    {
        const preset = this.presets[name]
        const random = (range) => range[0] + Math.random() * (range[1] - range[0])

        for(let n = 0; n < count; n++)
        {
            const i = this.cursor
            const i3 = i * 3
            this.cursor = (this.cursor + 1) % this.count

            // Position, slightly scattered
            this.attributes.position.array[i3 + 0] = position.x + (Math.random() - 0.5) * preset.offset * spread * 2
            this.attributes.position.array[i3 + 1] = position.y + (Math.random() - 0.5) * preset.offset * spread
            this.attributes.position.array[i3 + 2] = position.z + (Math.random() - 0.5) * preset.offset * spread * 2

            // Velocity: outward in a cone, plus some lift
            const angle = Math.random() * Math.PI * 2
            const speed = random(preset.speed)
            const outward = preset.spread * speed * spread
            this.data.velocity[i3 + 0] = Math.cos(angle) * outward * Math.random()
            this.data.velocity[i3 + 1] = preset.up * speed * (0.6 + Math.random() * 0.4)
            this.data.velocity[i3 + 2] = Math.sin(angle) * outward * Math.random()

            // Look
            this.color.set(this.swatch[preset.colors[Math.floor(Math.random() * preset.colors.length)]]).multiplyScalar(preset.brightness)
            this.attributes.color.array[i3 + 0] = this.color.r
            this.attributes.color.array[i3 + 1] = this.color.g
            this.attributes.color.array[i3 + 2] = this.color.b
            this.attributes.cell.array[i] = preset.cell
            this.attributes.rotation.array[i] = (Math.random() - 0.5) * (preset.spin > 1 ? Math.PI * 2 : 0.4)

            // Life
            this.data.maxLife[i] = random(preset.life)
            this.data.life[i] = this.data.maxLife[i]
            this.data.baseSize[i] = random(preset.size)
            this.data.gravity[i] = preset.gravity
            this.data.drag[i] = preset.drag
            this.data.spin[i] = (Math.random() - 0.5) * 2 * preset.spin
            this.data.grow[i] = preset.grow ?? 1
            this.data.sway[i] = preset.sway ?? 0
            this.data.seed[i] = Math.random() * 10
        }

        this.attributes.cell.needsUpdate = true
        this.attributes.color.needsUpdate = true
    }

    resize()
    {
        this.material.uniforms.uScale.value = this.sizes.height * this.sizes.pixelRatio * 0.5
    }

    update(delta)
    {
        const position = this.attributes.position.array
        const size = this.attributes.size.array
        const alpha = this.attributes.alpha.array
        const rotation = this.attributes.rotation.array
        const { velocity, life, maxLife, baseSize, gravity, drag, spin, grow, sway, seed } = this.data
        let anyAlive = false

        for(let i = 0; i < this.count; i++)
        {
            if(life[i] <= 0)
            {
                continue
            }

            anyAlive = true
            const i3 = i * 3
            life[i] -= delta

            // Dead this frame: hide
            if(life[i] <= 0)
            {
                size[i] = 0
                alpha[i] = 0
                continue
            }

            // Motion
            const damping = Math.exp(- drag[i] * delta)
            velocity[i3 + 0] *= damping
            velocity[i3 + 1] = velocity[i3 + 1] * damping - gravity[i] * delta
            velocity[i3 + 2] *= damping
            position[i3 + 0] += velocity[i3 + 0] * delta + Math.sin(life[i] * 3 + seed[i]) * sway[i] * delta
            position[i3 + 1] += velocity[i3 + 1] * delta
            position[i3 + 2] += velocity[i3 + 2] * delta
            rotation[i] += spin[i] * delta

            // Pop in, then shrink and fade out at the end of life
            const progress = 1 - life[i] / maxLife[i]
            const popIn = Math.min(1, progress * 8)
            const fadeOut = Math.min(1, life[i] / (maxLife[i] * 0.35))
            size[i] = baseSize[i] * popIn * (1 + (grow[i] - 1) * progress)
            alpha[i] = fadeOut
        }

        // Skip the upload when nothing moves
        if(anyAlive || this.wasAlive)
        {
            this.attributes.position.needsUpdate = true
            this.attributes.size.needsUpdate = true
            this.attributes.alpha.needsUpdate = true
            this.attributes.rotation.needsUpdate = true
        }
        this.wasAlive = anyAlive
    }
}
