import * as THREE from 'three'
import gsap from 'gsap'
import Experience from '../Experience.js'

const FLAT = 99 // A fold line this far out never touches the sticker

// Shared by every sticker, so night falls on all of them at once
export const sceneTint = { value: new THREE.Color('#ffffff') }

// The page curl: anything past the fold line wraps around a cylinder and comes back
// upside down. uFold is where the line sits along uDirection, from the sticker's centre
const CURL = /* glsl */`
    uniform vec2 uDirection;
    uniform float uFold;
    uniform float uRadius;

    vec3 curl(vec2 p, out float turn)
    {
        float past = dot(p, uDirection) - uFold;
        turn = clamp(past / uRadius, 0.0, 3.14159);
        if(past <= 0.0)
        {
            return vec3(p, 0.0);
        }

        float flatPart = max(0.0, past - 3.14159 * uRadius);
        float along = uFold + sin(turn) * uRadius - flatPart;
        return vec3(p + uDirection * (along - past - uFold), (1.0 - cos(turn)) * uRadius);
    }
`

const vertexShader = /* glsl */`
    ${CURL}
    uniform vec2 uOffset;
    varying vec2 vUv;
    varying float vTurn;

    void main()
    {
        vUv = uv;
        vec4 world = modelMatrix * vec4(curl(position.xy, vTurn), 1.0);
        world.xy += uOffset;
        gl_Position = projectionMatrix * viewMatrix * world;
    }
`

// Edges go through alpha to coverage: stickers stay in the depth buffer, so a curl can
// overlap itself, and still come out smooth
const fragmentShader = /* glsl */`
    uniform sampler2D uMap;
    uniform vec3 uTint;
    uniform vec3 uPaper;
    uniform vec3 uFill;
    uniform float uFilled;
    uniform float uFlash;
    uniform float uGrey;
    uniform float uTwoSided;
    varying vec2 vUv;
    varying float vTurn;

    void main()
    {
        vec4 texel = texture2D(uMap, vUv);
        float width = max(fwidth(texel.a), 0.0001);
        float alpha = clamp((texel.a - 0.5) / width + 0.5, 0.0, 1.0);
        if(alpha < 0.01)
        {
            discard;
        }

        vec3 colour = mix(texel.rgb, uFill, uFilled);
        colour = mix(colour, vec3(dot(colour, vec3(0.3, 0.6, 0.1)) * 0.6 + 0.3), uGrey);

        // Light rolls over the bend, and the underside is bare backing paper
        colour *= 1.0 - 0.28 * sin(min(vTurn, 1.5708));
        if(!gl_FrontFacing && uTwoSided > 0.5)
        {
            colour = uPaper * (0.74 + 0.26 * smoothstep(1.5708, 3.1, vTurn));
        }

        gl_FragColor = vec4(mix(colour, vec3(1.0), uFlash) * uTint, alpha);
        #include <colorspace_fragment>
    }
`

const shadowFragmentShader = /* glsl */`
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

export const createStickerMaterial = (map, { twoSided = false, fill = null, tint = sceneTint } = {}) =>
{
    const { palette } = new Experience().config
    return new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        side: THREE.DoubleSide,
        alphaToCoverage: true,
        uniforms:
        {
            uMap: { value: map },
            uTint: tint,
            uPaper: { value: new THREE.Color(palette.swatch.paper) },
            uFill: { value: new THREE.Color(fill ?? '#ffffff') },
            uFilled: { value: fill ? 1 : 0 },
            uFlash: { value: 0 },
            uGrey: { value: 0 },
            uTwoSided: { value: twoSided ? 1 : 0 },
            uDirection: { value: new THREE.Vector2(0, 1) },
            uFold: { value: FLAT },
            uRadius: { value: 0.1 },
            uOffset: { value: new THREE.Vector2() }
        }
    })
}

// Shadows write depth and refuse equal depth, so overlapping pieces never darken twice
export const createShadowMaterial = (map) =>
{
    const { palette, sticker } = new Experience().config
    return new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader: shadowFragmentShader,
        side: THREE.DoubleSide,
        transparent: true,
        depthFunc: THREE.LessDepth,
        uniforms:
        {
            uMap: { value: map },
            uColour: { value: new THREE.Color(palette.shadow.colour) },
            uOpacity: { value: palette.shadow.opacity },
            uDirection: { value: new THREE.Vector2(0, 1) },
            uFold: { value: FLAT },
            uRadius: { value: 0.1 },
            uOffset: { value: new THREE.Vector2().fromArray(sticker.restShadow) }
        }
    })
}

// A plane that covers an art box, in world units, with the art's own origin
export const createArtPlane = ([x, y, width, height], unit, segments = 1) =>
{
    const geometry = new THREE.PlaneGeometry(width * unit, height * unit, segments, segments)
    geometry.translate((x + width / 2) * unit, - (y + height / 2) * unit, 0)
    return geometry
}

// One die-cut sticker you can peel, carry and slap down
export default class Sticker
{
    constructor(name, piece, { scale = 1, shadow = true, map = null } = {})
    {
        this.experience = new Experience()
        this.config = this.experience.config.sticker
        this.stage = this.experience.world.stage
        this.scene = this.experience.scene

        // Setup
        this.name = name
        this.baseScale = scale
        this.scale = scale // Resting size, squash and lift are tweened around it
        this.held = false
        this.attached = false
        this.down = new THREE.Vector2()
        this.home = { x: 0, y: 0, rotation: 0 }
        this.velocity = new THREE.Vector2()
        this.lift = { value: 0, bend: 0 }

        // Half the art's size, less the empty margin around it
        const unit = this.experience.config.stage.artUnit
        this.half = new THREE.Vector2(piece.box[2] * unit * 0.36, piece.box[3] * unit * 0.36)

        this.group = new THREE.Group()
        this.geometry = createArtPlane(piece.box, unit, 28)
        const texture = map ?? this.experience.resources.items[name].map
        this.material = createStickerMaterial(texture, { twoSided: true })
        this.mesh = new THREE.Mesh(this.geometry, this.material)
        this.mesh.frustumCulled = false
        this.group.add(this.mesh)

        if(shadow)
        {
            this.shadowMaterial = createShadowMaterial(texture)
            this.shadow = new THREE.Mesh(this.geometry, this.shadowMaterial)
            this.shadow.frustumCulled = false
            this.shadow.position.z = - 0.04
            this.group.add(this.shadow)
        }

        this.setScale(scale)
        this.scene.add(this.group)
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

    setParent(parent)
    {
        parent.add(this.group)
    }

    setScale(scale)
    {
        this.scale = scale
        this.group.scale.setScalar(Math.max(scale, 0.0001))
    }

    setCurl(directionX, directionY, fold, radius = this.config.curlRadius)
    {
        this.applyCurl(this.material.uniforms, directionX, directionY, fold, radius)
        if(this.shadow)
        {
            this.applyCurl(this.shadowMaterial.uniforms, directionX, directionY, fold, radius)
        }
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
        return Math.abs(x - this.group.position.x) < this.half.x * this.scale + margin
            && Math.abs(y - this.group.position.y) < this.half.y * this.scale + margin
    }

    /**
     * Peeling
     */
    // A finger lands on it: still stuck, the pull starts here
    grab(x, y)
    {
        gsap.killTweensOf(this.group.scale)
        gsap.killTweensOf(this.group.position)
        gsap.killTweensOf(this.lift)
        this.held = true
        this.attached = true
        this.down.set(x, y)
        this.velocity.set(0, 0)
        this.lift.value = 0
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
            gsap.to(this.lift, { value: 1, duration: 0.18, ease: 'power2.out' })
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
        const targetY = y + (isTouch ? this.config.touchLift : 0) * this.lift.value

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
        this.group.scale.setScalar(this.scale * (1 + (this.config.liftScale - 1) * this.lift.value))

        // The trailing edge lifts
        const directionX = speed > 0.4 ? - this.velocity.x / speed : 0
        const directionY = speed > 0.4 ? - this.velocity.y / speed : - 1
        const extent = this.getExtent(directionX, directionY)
        this.setCurl(directionX, directionY, extent * (0.62 - Math.min(speed * 0.03, 0.4)), 0.42)
        this.updateShadow()
    }

    updateShadow()
    {
        if(!this.shadow)
        {
            return
        }

        const { restShadow, liftShadow } = this.config
        const lift = this.lift.value
        this.shadowMaterial.uniforms.uOffset.value.set(
            restShadow[0] + (liftShadow[0] - restShadow[0]) * lift,
            restShadow[1] + (liftShadow[1] - restShadow[1]) * lift
        )
    }

    // Peta! Flat again, with the squash of a palm behind it
    slap(rotation = this.group.rotation.z)
    {
        this.held = false
        this.attached = false
        this.lift.value = 0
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
        gsap.killTweensOf(this.lift)
        this.group.removeFromParent()
        this.geometry.dispose()
        this.material.dispose()
        this.shadowMaterial?.dispose()
    }
}
