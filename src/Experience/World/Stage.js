import * as THREE from 'three'
import gsap from 'gsap'
import Experience from '../Experience.js'
import { createPile, createVinyl, shapes } from './shapes.js'

// Scenery is placed by fractions, so it fits any screen.
// Far hills: x across the play area, y of the top, distance, radius, colour
const HILLS = [
    [0.02, 0.42, - 13, 8.5, 'near'], [1.0, 0.46, - 15, 9.5, 'near'],
    [0.5, 0.36, - 24, 13, 'far'], [- 0.35, 0.34, - 27, 15, 'far'], [1.4, 0.32, - 27, 15, 'far']
]
// Stars: x and y across the play area, distance, size, colour
const STARS = [
    [0.09, 0.44, - 1.5, 0.23, 'pink'], [0.3, 0.1, - 3, 0.24, 'yellow'], [0.66, 0.15, - 3, 0.2, 'white'],
    [0.92, 0.5, - 1.5, 0.24, 'yellow'], [0.22, 0.27, - 4, 0.15, 'white'], [0.83, 0.37, - 4, 0.17, 'pink']
]
// Trees: across the planet and back from its middle, then size
const TREES = [[- 0.42, - 0.52, 1], [0.5, - 0.5, 0.92], [0.3, - 0.68, 0.72]]
const FLOWERS = ['#ff7fae', '#ffffff', '#ffd90f']

const skyVertex = /* glsl */`
    varying vec3 vDirection;
    void main()
    {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
`
// Dotted paper, warming toward the horizon
const skyFragment = /* glsl */`
    uniform vec3 uColour;
    uniform vec3 uHorizon;
    varying vec3 vDirection;
    void main()
    {
        vec2 p = vDirection.xy / max(- vDirection.z, 0.1);
        vec2 grid = mat2(0.866, 0.5, - 0.5, 0.866) * p / 0.056;
        float spot = length(fract(grid) - 0.5);
        float edge = fwidth(spot);
        float dots = (1.0 - smoothstep(0.17 - edge, 0.17 + edge, spot)) * 0.24;
        vec3 colour = mix(uHorizon, uColour, smoothstep(- 0.12, 0.26, p.y));
        gl_FragColor = vec4(mix(colour, vec3(1.0), dots), 1.0);
        #include <colorspace_fragment>
    }
`

const position = new THREE.Vector3()
const normal = new THREE.Vector3()
const scale = new THREE.Vector3()
const matrix = new THREE.Matrix4()
const quaternion = new THREE.Quaternion()
const spin = new THREE.Quaternion()
const point = new THREE.Vector2()
const UP = new THREE.Vector3(0, 1, 0)

// The set: a small planet, its sky and its light, and the maths that fits them to any
// screen. The world's origin is the middle of the play area, whatever the UI leaves free
export default class Stage
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.front = this.experience.front
        this.camera = this.experience.camera
        this.ui = this.experience.ui
        this.time = this.experience.time
        this.config = this.experience.config.stage
        this.palette = this.experience.config.palette

        // Setup
        this.unit = 0.01 // World units per pixel
        this.center = new THREE.Vector2()
        this.play = { left: - 1, right: 1, top: 1, bottom: - 1 }
        this.screen = { left: - 1, right: 1, top: 1, bottom: - 1 }
        this.hill = { y: 0, width: 1, height: 1, depth: this.config.hillDepth }
        this.floor = 0
        this.area = { x: 0, y: 0, width: 1, height: 1 } // Play area in pixels, right now
        this.openness = { value: 0 }
        this.sceneName = 'day'
        this.owned = [] // Geometries and materials to dispose
        this.props = new THREE.Group()
        this.scene.add(this.props)

        this.setSky()
        this.setLights()
        this.setHills()
        this.setStars()
        this.setPlants()
        this.applyLayout(this.ui.layout)
        this.setScene('day', 0)
    }

    /**
     * Building
     */
    own(thing)
    {
        this.owned.push(thing)
        return thing
    }

    add(geometry, material, parent = this.props)
    {
        const mesh = new THREE.Mesh(geometry, material)
        parent.add(mesh)
        return mesh
    }

    setSky()
    {
        this.sky = this.own(new THREE.ShaderMaterial({
            vertexShader: skyVertex,
            fragmentShader: skyFragment,
            side: THREE.BackSide,
            depthWrite: false,
            uniforms: { uColour: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() } }
        }))
        const dome = this.add(this.own(new THREE.SphereGeometry(70, 48, 32)), this.sky)
        dome.renderOrder = - 1
    }

    setLights()
    {
        const { shadowSize } = this.config
        this.sun = new THREE.DirectionalLight()
        this.sun.position.set(- 5, 10, 7)
        this.sun.castShadow = true
        this.sun.shadow.mapSize.set(shadowSize, shadowSize)
        this.sun.shadow.radius = 4
        this.sun.shadow.normalBias = 0.04
        this.ambient = new THREE.HemisphereLight()
        this.props.add(this.sun, this.sun.target, this.ambient)

        // The sheet and the hand have their own lamp, so the view can move without them
        this.lamp = new THREE.DirectionalLight()
        this.lamp.position.set(- 3, 5, 9)
        this.lampFill = new THREE.HemisphereLight('#ffffff', '#cfe0ff')
        this.front.add(this.lamp, this.lampFill)
    }

    setHills()
    {
        this.hillMaterials = {
            near: this.own(new THREE.MeshStandardMaterial({ roughness: 0.95 })),
            far: this.own(new THREE.MeshStandardMaterial({ roughness: 0.95 }))
        }
        const ball = this.own(new THREE.SphereGeometry(1, 72, 48))
        this.hills = HILLS.map(([x, y, z, radius, colour]) =>
        {
            const mesh = this.add(ball, this.hillMaterials[colour])
            mesh.scale.setScalar(radius)
            return { mesh, x, y, z, radius }
        })

        // The planet: a ball stretched to the shape groundAt() describes
        this.grass = this.own(new THREE.MeshStandardMaterial({ roughness: 0.85 }))
        this.planet = this.add(ball, this.grass)
        this.planet.receiveShadow = true
    }

    setStars()
    {
        const { swatch } = this.palette
        const geometry = this.own(shapes.star())
        const materials = {}
        for(const name of ['yellow', 'pink', 'white'])
        {
            materials[name] = this.own(createVinyl(swatch[name]))
        }
        this.stars = STARS.map(([x, y, z, size, colour], index) =>
        {
            const mesh = this.add(geometry, materials[colour])
            mesh.scale.setScalar(size)
            return { mesh, x, y, z, turn: index * 0.7 }
        })
    }

    // Trees, flowers and grass. Everything repeated is one instanced draw
    setPlants()
    {
        const { swatch } = this.palette
        const trunk = this.own(new THREE.CylinderGeometry(0.13, 0.19, 0.9, 16).translate(0, 0.38, 0))
        const crown = this.own(createPile([[0, 1.25, 0, 0.62], [0.36, 1.66, 0.05, 0.42], [- 0.38, 1.54, 0.08, 0.38]]))
        const fruit = this.own(createPile([[0.2, 1.3, 0.6, 0.085], [- 0.3, 1.12, 0.52, 0.085], [0.44, 1.74, 0.42, 0.075]], 16))
        const bark = this.own(createVinyl('#b9713f'))
        const red = this.own(createVinyl(swatch.red))
        this.leaves = this.own(createVinyl('#2fae5b'))
        this.trees = TREES.map(([u, v, size]) =>
        {
            const group = new THREE.Group()
            for(const [geometry, material] of [[trunk, bark], [crown, this.leaves], [fruit, red]])
            {
                const mesh = this.add(geometry, material, group)
                mesh.castShadow = mesh.receiveShadow = true
            }
            group.scale.setScalar(size)
            this.props.add(group)
            return { group, u, v }
        })

        // Scattered by a formula, so the meadow is the same every time
        const spots = []
        for(let i = 0; i < 90; i++)
        {
            const u = Math.sin(i * 12.9) * 0.9
            const v = Math.cos(i * 7.3) * 0.62
            if(Math.hypot(u, v) < 0.92 && Math.hypot(u, v * 1.4) > 0.16)
            {
                spots.push({ u, v, turn: i * 1.3 })
            }
        }
        const instance = (geometry, material, list) =>
        {
            const mesh = new THREE.InstancedMesh(this.own(geometry), this.own(material), list.length)
            mesh.frustumCulled = false
            mesh.receiveShadow = true
            this.props.add(mesh)
            this.plants.push({ mesh, list })
            return mesh
        }
        this.plants = []
        const blades = [- 1, 0, 1].map((k) => [k * 0.07, 0.1, 0, k])
        const tuft = new THREE.BufferGeometry()
        const cone = new THREE.ConeGeometry(0.045, 0.28, 6)
        this.mergeInto(tuft, blades.map(([x, y, z, k]) => cone.clone().rotateZ(- k * 0.35).translate(x, y, z)))
        cone.dispose()
        this.blades = new THREE.MeshStandardMaterial({ roughness: 0.8 })
        instance(tuft, this.blades, spots.filter((_, index) => index % 3))

        const flowers = spots.filter((_, index) => index % 3 === 0)
        const petals = []
        for(let i = 0; i < 5; i++)
        {
            const angle = i / 5 * Math.PI * 2
            petals.push([Math.cos(angle) * 0.1, 0.17, Math.sin(angle) * 0.1, 0.075])
        }
        const petalMesh = instance(createPile(petals, 12), createVinyl('#ffffff'), flowers)
        flowers.forEach((_, index) => petalMesh.setColorAt(index, new THREE.Color(FLOWERS[index % 3])))
        instance(createPile([[0, 0.2, 0, 0.065]], 12), createVinyl('#ffb400'), flowers)
    }

    mergeInto(target, parts)
    {
        const positions = []
        const normals = []
        for(const part of parts)
        {
            const flat = part.toNonIndexed()
            positions.push(...flat.attributes.position.array)
            normals.push(...flat.attributes.normal.array)
            flat.dispose()
            part.dispose()
        }
        target.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
        target.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
    }

    /**
     * Layout
     */
    // The UI measured the page: work out the scale and place the set
    applyLayout(layout)
    {
        this.layout = layout
        const { width, height, side } = layout
        const { lerp } = THREE.MathUtils

        // In a storm the sheet slides away and the view pulls back to fill the space
        const { play } = this
        const open = this.openness.value
        const area = this.area
        for(const key in area)
        {
            area[key] = lerp(layout.play[key], layout.open[key], open)
        }
        const minHeight = lerp(this.config.minHeight, this.config.stormHeight, open)
        this.unit = Math.max(this.config.minWidth / area.width, minHeight / area.height)
        this.center.set(area.x + area.width / 2, area.y + area.height / 2)

        this.setRect(play, area.x, area.y, area.width, area.height)
        this.setRect(this.screen, 0, 0, width, height)
        this.floor = side ? this.screen.bottom : this.play.bottom
        this.camera.frame(this.screen.left, this.screen.right, this.screen.top, this.screen.bottom)

        // Taller screens lift the hill a little rather than leaving it all to the sky
        const spare = play.top - play.bottom - this.config.minHeight
        this.hill.y = play.bottom - (- this.config.minHeight / 2 - this.config.groundY) + spare * lerp(0.25, 0.42, open)
        this.hill.width = Math.min(this.config.hillWidth, play.right * 1.22)
        this.hill.height = this.config.hillHeight + spare * 0.2
        this.planet.scale.set(this.hill.width, this.hill.height, this.hill.depth)
        this.planet.position.set(0, this.hill.y - this.hill.height, 0)

        this.placeScenery()

        // Only the part of the planet you can see needs shadows
        const { camera } = this.sun.shadow
        const reach = Math.max(play.right, 3) + 2
        camera.left = - reach
        camera.right = reach
        camera.top = 7
        camera.bottom = - 6
        camera.far = 30
        camera.updateProjectionMatrix()
        this.sun.target.position.set(0, this.hill.y + 1, 0)
        this.sun.position.set(- 5, this.hill.y + 11, 7)
    }

    placeScenery()
    {
        const { left, right, top, bottom } = this.play
        for(const { mesh, x, y, z, radius } of this.hills)
        {
            this.camera.reach(left + (right - left) * x, top - (top - bottom) * y, z, point, this.camera.rest)
            mesh.position.set(point.x, point.y - radius, z)
        }
        for(const { mesh, x, y, z } of this.stars)
        {
            this.camera.reach(left + (right - left) * x, top - (top - bottom) * y, z, point, this.camera.rest)
            mesh.position.set(point.x, point.y, z)
        }
        for(const { group, u, v } of this.trees)
        {
            this.standOn(u * this.hill.width, v * this.hill.depth, group.position, group.quaternion)
        }
        for(const { mesh, list } of this.plants)
        {
            for(let i = 0; i < list.length; i++)
            {
                const { u, v, turn } = list[i]
                this.standOn(u * this.hill.width, v * this.hill.depth, position, quaternion)
                quaternion.multiply(spin.setFromAxisAngle(UP, turn))
                mesh.setMatrixAt(i, matrix.compose(position, quaternion, scale.setScalar(1)))
            }
            mesh.instanceMatrix.needsUpdate = true
        }
    }

    // A spot on the planet's skin, upright from the ground
    standOn(x, z, target, rotation)
    {
        const { width, height, depth, y } = this.hill
        const rise = Math.sqrt(Math.max(0, 1 - (x / width) ** 2 - (z / depth) ** 2))
        target.set(x, y - height + height * rise, z)
        normal.set(x / width ** 2, rise / height, z / depth ** 2).normalize()
        rotation?.setFromUnitVectors(UP, normal)
        return target
    }

    setRect(target, x, y, width, height)
    {
        target.left = this.toX(x)
        target.right = this.toX(x + width)
        target.top = this.toY(y)
        target.bottom = this.toY(y + height)
    }

    toX(pixels)
    {
        return (pixels - this.center.x) * this.unit
    }

    toY(pixels)
    {
        return (this.center.y - pixels) * this.unit
    }

    // Height of the grass at x, or the bottom of the play area past the hill's edge
    groundAt(x)
    {
        const ratio = x / this.hill.width
        if(Math.abs(ratio) >= 0.97)
        {
            return this.floor
        }
        return Math.max(this.floor, this.hill.y - this.hill.height + this.hill.height * Math.sqrt(1 - ratio * ratio))
    }

    // How far from the middle the pet may wander
    getWalkRange()
    {
        return Math.min(this.hill.width * 0.62, this.play.right - 1.25)
    }

    /**
     * Day, night and storm
     */
    setScene(name, duration = this.config.sceneFade)
    {
        this.sceneName = name
        const { sky, horizon, near, far, grass, blades, leaves, sun, ambient, lamp, reflections } = this.palette.scenes[name]
        this.fade(this.sky.uniforms.uColour.value, sky, duration)
        this.fade(this.sky.uniforms.uHorizon.value, horizon, duration)
        this.fade(this.hillMaterials.near.color, near, duration)
        this.fade(this.hillMaterials.far.color, far, duration)
        this.fade(this.grass.color, grass, duration)
        this.fade(this.blades.color, blades, duration)
        this.fade(this.leaves.color, leaves, duration)
        this.fade(this.sun.color, sun[0], duration)
        this.fade(this.ambient.color, ambient[0], duration)
        this.fade(this.ambient.groundColor, ambient[1], duration)
        this.fade(this.lamp.color, lamp[0], duration)
        this.dim(this.sun, 'intensity', sun[1], duration)
        this.dim(this.ambient, 'intensity', ambient[2], duration)
        this.dim(this.lamp, 'intensity', lamp[1], duration)
        this.dim(this.lampFill, 'intensity', lamp[2], duration)
        this.dim(this.scene, 'environmentIntensity', reflections, duration)
        this.dim(this.front, 'environmentIntensity', reflections, duration)

        const open = name === 'storm' ? 1 : 0
        if(this.openness.value !== open)
        {
            gsap.killTweensOf(this.openness)
            gsap.to(this.openness, { value: open, duration: duration * 0.8, ease: 'power2.inOut', onUpdate: () => this.experience.world.resize() })
        }
    }

    fade(colour, target, duration)
    {
        const { r, g, b } = new THREE.Color(target)
        gsap.killTweensOf(colour)
        gsap.to(colour, { r, g, b, duration, ease: 'power1.inOut' })
    }

    dim(thing, key, value, duration)
    {
        gsap.killTweensOf(thing, key)
        gsap.to(thing, { [key]: value, duration, ease: 'power1.inOut' })
    }

    update()
    {
        const seconds = this.time.elapsed * 0.001
        const sway = this.camera.reducedMotion ? 0 : 1
        for(let i = 0; i < this.stars.length; i++)
        {
            const { mesh, turn } = this.stars[i]
            mesh.rotation.set(0.15, Math.sin(seconds * 0.5 * sway + turn * 3) * 0.7, 0.25 + Math.sin(seconds * 0.4 * sway + turn) * 0.2)
        }
    }

    destroy()
    {
        const colours = [this.sky.uniforms.uColour.value, this.sky.uniforms.uHorizon.value, this.sun.color, this.ambient.color, this.ambient.groundColor, this.lamp.color]
        const materials = [this.hillMaterials.near, this.hillMaterials.far, this.grass, this.blades, this.leaves]
        gsap.killTweensOf([...colours, ...materials.map((material) => material.color), this.sun, this.ambient, this.lamp, this.lampFill, this.scene, this.front, this.openness])
        for(const { mesh } of this.plants)
        {
            mesh.dispose()
        }
        this.owned.forEach((thing) => thing.dispose())
        this.sun.dispose()
        this.lamp.dispose()
        this.scene.remove(this.props)
        this.front.remove(this.lamp, this.lampFill)
    }
}
