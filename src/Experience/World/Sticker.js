import * as THREE from 'three'
import gsap from 'gsap'
import Experience from '../Experience.js'

const FLAT = 99 // A fold line this far out never touches the sticker

// The page curl: anything past the fold line wraps around a cylinder and comes back
// upside down. uFold is where the line sits along uDirection, from the sticker's centre.
// The padding squashes toward the bend, or the folded half would push through the other
const CURL = /* glsl */`
    uniform vec2 uDirection;
    uniform float uFold;
    uniform float uRadius;

    vec3 curl(vec3 p, out float turn)
    {
        float past = dot(p.xy, uDirection) - uFold;
        float puff = p.z * (1.0 - 0.92 * smoothstep(- 2.5 * uRadius, uRadius, past));
        turn = clamp(past / uRadius, 0.0, 3.14159);
        if(past <= 0.0)
        {
            return vec3(p.xy, puff);
        }

        float flatPart = max(0.0, past - 3.14159 * uRadius);
        float along = sin(turn) * uRadius - flatPart - past - sin(turn) * puff;
        return vec3(p.xy + uDirection * along, (1.0 - cos(turn)) * uRadius + cos(turn) * puff);
    }

    vec3 curlNormal(vec3 n, float turn)
    {
        float along = dot(n.xy, uDirection);
        vec2 across = n.xy - uDirection * along;
        return vec3(across + uDirection * (along * cos(turn) - n.z * sin(turn)), along * sin(turn) + n.z * cos(turn));
    }
`

const createCurl = () => ({
    uDirection: { value: new THREE.Vector2(0, 1) },
    uFold: { value: FLAT },
    uRadius: { value: 0.1 }
})

// Glossy vinyl with the drawing on it. Edges go through alpha to coverage, so stickers
// stay in the depth buffer and a curl can overlap itself. The underside is bare paper
export const createStickerMaterial = (map) =>
{
    const { palette, sticker } = new Experience().config
    const material = new THREE.MeshStandardMaterial({ map, roughness: sticker.roughness, side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true })
    const uniforms = { ...createCurl(), uPaper: { value: new THREE.Color(palette.swatch.paper) } }
    material.uniforms = uniforms
    material.onBeforeCompile = (shader) =>
    {
        Object.assign(shader.uniforms, uniforms)
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', `#include <common>\n${CURL}\nvarying vec3 vBack;`)
            .replace('#include <beginnormal_vertex>', /* glsl */`
                float turn;
                vec3 curled = curl(position, turn);
                vec3 objectNormal = curlNormal(normal, turn);
                vBack = - normalize(normalMatrix * curlNormal(vec3(0.0, 0.0, 1.0), turn));
            `)
            .replace('#include <begin_vertex>', 'vec3 transformed = curled;')
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform vec3 uPaper;\nvarying vec3 vBack;')
            .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nif(!gl_FrontFacing) diffuseColor.rgb = uPaper;')
            .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif(!gl_FrontFacing) normal = normalize(vBack);')
    }
    material.customProgramCacheKey = () => 'sticker'
    return material
}

const silhouetteVertex = /* glsl */`
    ${CURL}
    uniform vec2 uOffset;
    varying vec2 vUv;
    void main()
    {
        vUv = uv;
        float turn;
        vec4 world = modelMatrix * vec4(curl(vec3(position.xy, 0.0), turn).xy, 0.0, 1.0);
        world.xy += uOffset;
        gl_Position = projectionMatrix * viewMatrix * world;
    }
`
const silhouetteFragment = /* glsl */`
    uniform sampler2D uMap;
    uniform vec3 uColour;
    uniform float uOpacity;
    varying vec2 vUv;
    void main()
    {
        float alpha = smoothstep(0.3, 0.7, texture2D(uMap, vUv).a);
        if(alpha < 0.02)
        {
            discard;
        }
        gl_FragColor = vec4(uColour, alpha * uOpacity);
        #include <colorspace_fragment>
    }
`

// The sticker's flat outline in one colour: its shadow on the sheet, or the empty slot
export const createSilhouetteMaterial = (map, colour, opacity = 1) => new THREE.ShaderMaterial({
    vertexShader: silhouetteVertex,
    fragmentShader: silhouetteFragment,
    side: THREE.DoubleSide,
    transparent: true,
    uniforms: {
        ...createCurl(),
        uMap: { value: map },
        uColour: { value: new THREE.Color(colour) },
        uOpacity: { value: opacity },
        uOffset: { value: new THREE.Vector2() }
    }
})

const point = new THREE.Vector2()

// One puffy sticker you can peel, carry and slap down. It lives in the world, or in front
// of it: on the sheet and in your hand
export default class Sticker
{
    constructor(name, piece, { scale = 1, curlRadius } = {})
    {
        this.experience = new Experience()
        this.config = this.experience.config.sticker
        this.stage = this.experience.world.stage
        this.camera = this.experience.camera

        // Setup
        this.name = name
        this.curlRadius = curlRadius ?? this.config.curlRadius
        this.baseScale = scale
        this.scale = scale // Resting size, squash and lift are tweened around it
        this.held = false
        this.attached = false
        this.down = new THREE.Vector2()
        this.home = { x: 0, y: 0, rotation: 0 }
        this.velocity = new THREE.Vector2()
        this.raise = { value: 0 }

        // Half the art's size, less the empty margin around it
        const unit = this.experience.config.stage.artUnit
        this.half = new THREE.Vector2(piece.box[2] * unit * 0.36, piece.box[3] * unit * 0.36)

        const { map, geometry } = this.experience.resources.items[name]
        this.group = new THREE.Group()
        this.material = createStickerMaterial(map)
        this.mesh = new THREE.Mesh(geometry, this.material)
        this.mesh.frustumCulled = false
        this.mesh.castShadow = true

        const { shadow } = this.experience.config.palette
        this.shadowMaterial = createSilhouetteMaterial(map, shadow.colour, shadow.opacity)
        this.shadow = new THREE.Mesh(geometry, this.shadowMaterial)
        this.shadow.frustumCulled = false
        this.shadow.position.z = - 0.015
        this.group.add(this.mesh, this.shadow)

        this.updateShadow()
        this.setScale(scale)
        this.setFront(false)
    }

    /**
     * Placing
     */
    place(x, y, z, rotation = 0)
    {
        this.home.x = x
        this.home.y = y
        this.home.rotation = rotation
        this.group.position.set(x, y, z)
        this.group.rotation.z = rotation
        return this
    }

    // In front it hovers over the page with a printed shadow, in the world it casts a real one
    setFront(isFront)
    {
        const { scene, front } = this.experience
        this.isFront = isFront
        this.shadow.visible = isFront
        ;(isFront ? front : scene).add(this.group)
        return this
    }

    // Off the scenery and into the hand
    lift()
    {
        this.setFront(true)
        this.group.position.z = this.config.heldZ
    }

    // The page may change shape in the middle of a pop: the new size wins
    setScale(scale)
    {
        gsap.killTweensOf(this.group.scale)
        this.scale = scale
        this.group.scale.setScalar(Math.max(scale, 0.0001))
    }

    setCurl(directionX, directionY, fold, radius = this.curlRadius)
    {
        this.applyCurl(this.material.uniforms, directionX, directionY, fold, radius)
        this.applyCurl(this.shadowMaterial.uniforms, directionX, directionY, fold, radius)
    }

    applyCurl(uniforms, directionX, directionY, fold, radius)
    {
        uniforms.uDirection.value.set(directionX, directionY)
        uniforms.uFold.value = fold
        uniforms.uRadius.value = radius
    }

    flatten()
    {
        this.setCurl(0, 1, FLAT)
    }

    // How far the art reaches from its centre in a direction
    getExtent(directionX, directionY)
    {
        return this.half.x * Math.abs(directionX) + this.half.y * Math.abs(directionY)
    }

    contains(x, y, margin = 0)
    {
        const { position } = this.group
        const { x: atX, y: atY } = this.isFront ? point.set(x, y) : this.camera.reach(x, y, position.z, point)
        return Math.abs(atX - position.x) < this.half.x * this.scale + margin && Math.abs(atY - position.y) < this.half.y * this.scale + margin
    }

    /**
     * Peeling
     */
    // A finger lands on it: still stuck, the pull starts here
    grab(x, y)
    {
        gsap.killTweensOf(this.group.scale)
        gsap.killTweensOf(this.group.position)
        gsap.killTweensOf(this.raise)
        this.held = true
        this.attached = true
        this.down.set(x, y)
        this.velocity.set(0, 0)
        this.raise.value = 0
    }

    // Returns how peeled it is, 0 to 1. At 1 it comes off
    pull(x, y)
    {
        const dx = (x - this.down.x) / this.scale
        const dy = (y - this.down.y) / this.scale
        const distance = Math.hypot(dx, dy)
        if(distance < 0.02)
        {
            this.flatten()
            return 0
        }

        // The fold runs across the pull, and the far edge folds over toward the finger
        const angle = - this.group.rotation.z
        const cos = Math.cos(angle)
        const sin = Math.sin(angle)
        const directionX = - (dx * cos - dy * sin) / distance
        const directionY = - (dx * sin + dy * cos) / distance
        const extent = this.getExtent(directionX, directionY)
        this.setCurl(directionX, directionY, extent - distance * 0.55)

        const progress = distance / (extent * 2 * this.config.detach)
        if(progress >= 1)
        {
            this.attached = false
            gsap.to(this.raise, { value: 1, duration: 0.18, ease: 'power2.out' })
        }
        return Math.min(progress, 1)
    }

    // Not pulled far enough: it springs back flat
    settle()
    {
        this.held = false
        this.attached = false
        this.flatten()
    }

    // Off the sheet: chase the finger, tilt with the speed, one edge flapping behind
    follow(x, y, isTouch, delta)
    {
        const position = this.group.position
        const blend = 1 - Math.exp(- delta * this.config.follow)
        const targetY = y + (isTouch ? this.config.touchLift : 0) * this.raise.value

        const moveX = (x - position.x) * blend
        const moveY = (targetY - position.y) * blend
        position.x += moveX
        position.y += moveY
        if(delta > 0)
        {
            this.velocity.x += (moveX / delta - this.velocity.x) * 0.25
            this.velocity.y += (moveY / delta - this.velocity.y) * 0.25
        }

        const speed = this.velocity.length()
        const lean = THREE.MathUtils.clamp(- this.velocity.x * 0.035, - 0.5, 0.5)
        this.group.rotation.z += (lean - this.group.rotation.z) * blend
        this.group.scale.setScalar(this.scale * (1 + (this.config.liftScale - 1) * this.raise.value))

        // The trailing edge lifts
        const directionX = speed > 0.4 ? - this.velocity.x / speed : 0
        const directionY = speed > 0.4 ? - this.velocity.y / speed : - 1
        const extent = this.getExtent(directionX, directionY)
        this.setCurl(directionX, directionY, extent * (0.62 - Math.min(speed * 0.03, 0.4)), 0.42)
        this.updateShadow()
    }

    updateShadow()
    {
        const { restShadow, liftShadow } = this.config
        const lift = this.raise.value
        this.shadowMaterial.uniforms.uOffset.value.set(
            restShadow[0] + (liftShadow[0] - restShadow[0]) * lift,
            restShadow[1] + (liftShadow[1] - restShadow[1]) * lift
        )
    }

    // Slap! Flat again, with the squash of a palm behind it
    slap(rotation = this.group.rotation.z)
    {
        this.held = false
        this.attached = false
        this.raise.value = 0
        this.updateShadow()
        this.flatten()
        this.group.rotation.z = rotation
        gsap.killTweensOf(this.group.scale)
        gsap.fromTo(
            this.group.scale,
            { x: this.scale * 1.22, y: this.scale * 0.82 },
            { x: this.scale, y: this.scale, duration: 0.45, ease: 'elastic.out(1, 0.45)' }
        )
    }

    // Fresh off the printer
    appear(scale = this.baseScale, delay = 0)
    {
        this.setScale(scale)
        gsap.killTweensOf(this.group.scale)
        gsap.fromTo(
            this.group.scale,
            { x: 0.0001, y: 0.0001 },
            { x: scale, y: scale, duration: 0.4, delay, ease: 'back.out(2)' }
        )
    }

    vanish(onDone)
    {
        this.held = false
        gsap.killTweensOf(this.group.scale)
        gsap.to(this.group.scale, { x: 0.0001, y: 0.0001, duration: 0.18, ease: 'power2.in', onComplete: onDone })
    }

    destroy()
    {
        gsap.killTweensOf(this.group.scale)
        gsap.killTweensOf(this.group.position)
        gsap.killTweensOf(this.raise)
        this.group.removeFromParent()
        this.material.dispose()
        this.shadowMaterial.dispose()
    }
}
