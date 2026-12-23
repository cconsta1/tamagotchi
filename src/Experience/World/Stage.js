import * as THREE from 'three'
import gsap from 'gsap'
import Experience from '../Experience.js'
import { sceneTint } from './Sticker.js'

// Torn paper corners, as fractions of the screen (y down)
const SHARDS = [
    [[- 0.05, - 0.05], [0.325, - 0.05], [0.156, 0.43], [- 0.05, 0.34]],
    [[1.05, - 0.05], [1.05, 0.53], [0.7, 0.3], [0.63, - 0.05]],
    [[- 0.05, 1.05], [- 0.05, 0.63], [0.262, 0.8], [0.18, 1.05]],
    [[1.05, 1.05], [1.05, 0.7], [0.83, 0.82], [0.77, 1.05]]
]
// x, y as fractions, then size, turn and which paper they are cut from
const STARS = [
    [0.075, 0.5, 0.5, 0.2, 'white'], [0.39, 0.14, 0.34, 0.2, 'shard'], [0.77, 0.15, 0.32, - 0.3, 'base'],
    [0.93, 0.44, 0.42, - 0.2, 'base'], [0.33, 0.6, 0.26, 0.4, 'shard'], [0.68, 0.52, 0.3, - 0.1, 'shard'],
    [0.2, 0.2, 0.24, - 0.4, 'base'], [0.56, 0.3, 0.2, 0.5, 'white']
]

const paperVertex = /* glsl */`
    varying vec2 vWorld;
    void main()
    {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xy;
        gl_Position = projectionMatrix * viewMatrix * world;
    }
`
const paperFragment = /* glsl */`
    uniform vec3 uColour;
    uniform float uDots;
    varying vec2 vWorld;
    void main()
    {
        vec2 grid = mat2(0.866, 0.5, - 0.5, 0.866) * vWorld / 0.52;
        float spot = length(fract(grid) - 0.5);
        float edge = fwidth(spot);
        float dots = (1.0 - smoothstep(0.17 - edge, 0.17 + edge, spot)) * uDots;
        gl_FragColor = vec4(mix(uColour, vec3(1.0), dots), 1.0);
        #include <colorspace_fragment>
    }
`

// The set: paper sky, hill, and the maths that fits them to any screen.
// The world's origin is the middle of the play area, whatever the UI leaves free
export default class Stage
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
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
        this.hill = { y: 0, width: 1, height: 1 }
        this.floor = 0
        this.area = { x: 0, y: 0, width: 1, height: 1 } // Play area in pixels, right now
        this.openness = { value: 0 }
        this.sceneName = 'day'

        this.setPaper()
        this.setHill()
        this.applyLayout(this.ui.layout)
    }

    /**
     * Building
     */
    createPaper(colour, dots)
    {
        return new THREE.ShaderMaterial({
            vertexShader: paperVertex,
            fragmentShader: paperFragment,
            uniforms: { uColour: { value: new THREE.Color(colour) }, uDots: { value: dots } }
        })
    }

    setPaper()
    {
        const day = this.palette.scenes.day
        this.papers = {
            base: this.createPaper(day.base, 0.26),
            shard: this.createPaper(day.shard, 0.26),
            white: this.createPaper('#ffffff', 0)
        }

        this.sky = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.papers.base)
        this.sky.position.z = - 30
        this.scene.add(this.sky)

        // One geometry in fraction space, stretched over the screen
        const shapes = SHARDS.map((points) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x - 0.5, 0.5 - y))))
        this.shards = new THREE.Mesh(new THREE.ShapeGeometry(shapes), this.papers.shard)
        this.shards.position.z = - 29
        this.scene.add(this.shards)

        const points = []
        for(let i = 0; i < 10; i++)
        {
            const radius = i % 2 ? 0.44 : 1
            const angle = Math.PI / 2 + i * Math.PI / 5
            points.push(new THREE.Vector2(Math.cos(angle) * radius, Math.sin(angle) * radius))
        }
        this.starGeometry = new THREE.ShapeGeometry(new THREE.Shape(points))
        this.stars = STARS.map(([x, y, size, turn, paper]) =>
        {
            const mesh = new THREE.Mesh(this.starGeometry, this.papers[paper])
            mesh.scale.setScalar(size)
            mesh.position.z = - 28
            this.scene.add(mesh)
            return { mesh, x, y, turn }
        })
    }

    // Four stacked ellipses: shadow, white border, ink, grass
    setHill()
    {
        const { swatch, scenes, shadow } = this.palette
        this.hillGeometry = new THREE.CircleGeometry(1, 96)
        this.hillPaper = this.createPaper(scenes.day.grass, 0)
        const layer = (material, grow, z) =>
        {
            const mesh = new THREE.Mesh(this.hillGeometry, material)
            mesh.position.z = z
            this.scene.add(mesh)
            return { mesh, grow }
        }
        this.hillLayers = [
            layer(new THREE.MeshBasicMaterial({ color: shadow.colour, transparent: true, opacity: shadow.opacity }), 0.2, - 20.3),
            layer(new THREE.MeshBasicMaterial({ color: swatch.white }), 0.18, - 20.2),
            layer(new THREE.MeshBasicMaterial({ color: swatch.ink }), 0.08, - 20.1),
            layer(this.hillPaper, 0, - 20)
        ]
    }

    /**
     * Layout
     */
    // The UI measured the page: work out the scale and place the set
    applyLayout(layout)
    {
        this.layout = layout
        const { width, height, side } = layout

        // In a storm the sheet slides away and the view pulls back to fill the space
        const { play } = this
        const open = this.openness.value
        const area = this.area
        for(const key in area)
        {
            area[key] = THREE.MathUtils.lerp(layout.play[key], layout.open[key], open)
        }
        const minHeight = THREE.MathUtils.lerp(this.config.minHeight, this.config.stormHeight, open)
        this.unit = Math.max(this.config.minWidth / area.width, minHeight / area.height)
        this.center.set(area.x + area.width / 2, area.y + area.height / 2)

        this.setRect(play, area.x, area.y, area.width, area.height)
        this.setRect(this.screen, 0, 0, width, height)
        this.floor = side ? this.screen.bottom : this.play.bottom
        this.camera.frame(this.screen.left, this.screen.right, this.screen.top, this.screen.bottom)

        // Taller screens lift the hill a little rather than leaving it all to the sky
        const spare = play.top - play.bottom - this.config.minHeight
        this.hill.y = this.play.bottom - (- this.config.minHeight / 2 - this.config.groundY) + spare * THREE.MathUtils.lerp(0.25, 0.42, open)
        this.hill.width = Math.min(this.config.hillWidth, this.play.right * 1.22)
        this.hill.height = this.config.hillHeight + spare * 0.2
        for(let i = 0; i < this.hillLayers.length; i++)
        {
            const { mesh, grow } = this.hillLayers[i]
            mesh.scale.set(this.hill.width + grow, this.hill.height + grow, 1)
            mesh.position.x = i === 0 ? 0.05 : 0
            mesh.position.y = this.hill.y - this.hill.height - (i === 0 ? 0.1 : 0)
        }

        const screenWidth = this.screen.right - this.screen.left
        const screenHeight = this.screen.top - this.screen.bottom
        const middleX = (this.screen.left + this.screen.right) / 2
        const middleY = (this.screen.top + this.screen.bottom) / 2
        this.middle = { x: middleX, y: middleY }
        this.sky.scale.set(screenWidth * 1.1, screenHeight * 1.1, 1)
        this.sky.position.set(middleX, middleY, - 30)
        this.shards.scale.set(screenWidth, screenHeight, 1)
        this.shards.position.set(middleX, middleY, - 29)
        for(const star of this.stars)
        {
            star.mesh.position.x = this.play.left + (this.play.right - this.play.left) * star.x
            star.mesh.position.y = this.play.top - (this.play.top - this.play.bottom) * star.y
        }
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
        const { base, shard, tint, grass } = this.palette.scenes[name]
        this.fade(this.papers.base.uniforms.uColour.value, base, duration)
        this.fade(this.papers.shard.uniforms.uColour.value, shard, duration)
        this.fade(this.hillPaper.uniforms.uColour.value, grass, duration)
        this.fade(sceneTint.value, tint, duration)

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

    update()
    {
        // The paper sways a touch, enough to feel hung rather than painted
        const seconds = this.time.elapsed * 0.001
        const sway = this.camera.reducedMotion ? 0 : this.config.parallax
        this.shards.position.x = this.middle.x + Math.sin(seconds * 0.35) * sway
        this.shards.position.y = this.middle.y + Math.cos(seconds * 0.27) * sway * 0.6
        for(let i = 0; i < this.stars.length; i++)
        {
            const star = this.stars[i]
            star.mesh.rotation.z = star.turn + (sway ? Math.sin(seconds * 0.6 + i * 1.7) * 0.16 : 0)
        }
    }

    destroy()
    {
        for(const name in this.papers)
        {
            gsap.killTweensOf(this.papers[name].uniforms.uColour.value)
            this.papers[name].dispose()
        }
        gsap.killTweensOf(this.hillPaper.uniforms.uColour.value)
        gsap.killTweensOf(sceneTint.value)
        gsap.killTweensOf(this.openness)
        sceneTint.value.set('#ffffff')

        this.scene.remove(this.sky, this.shards)
        this.sky.geometry.dispose()
        this.shards.geometry.dispose()
        for(const { mesh } of this.stars)
        {
            this.scene.remove(mesh)
        }
        this.starGeometry.dispose()
        for(const { mesh } of this.hillLayers)
        {
            this.scene.remove(mesh)
            mesh.material.dispose()
        }
        this.hillGeometry.dispose()
    }
}
