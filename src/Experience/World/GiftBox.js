import * as THREE from 'three'
import gsap from 'gsap'
import Experience from '../Experience.js'
import EventEmitter from '../Utils/EventEmitter.js'

// The gift box egg: wobbles, gets charged by taps, then bursts open
// States: idle, charging, opening, open
export default class GiftBox extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.scene = this.experience.scene
        this.resources = this.experience.resources
        this.time = this.experience.time
        this.debug = this.experience.debug
        this.config = this.experience.config
        this.environment = this.experience.world.environment
        this.particles = this.experience.world.particles

        // Setup
        this.resource = this.resources.items.giftBoxModel
        this.state = 'idle'
        this.charge = 0
        this.shake = { angle: 0, squash: 0, hover: 0 }
        this.lid = { lift: 0, spin: 0 }
        this.calls = [] // Pending delayed taps and open, killed on reset
        this.topPoint = new THREE.Vector3(0, 1.6, 0)

        // Debug
        if(this.debug.active)
        {
            this.debugFolder = this.debug.ui.addFolder('Gift box')
            this.debugFolder.add({ tap: () => this.tap() }, 'tap')
            this.debugFolder.add({ autoOpen: () => this.autoOpen() }, 'autoOpen')
        }

        this.setModel()
        this.setAnimation()
        this.setLid()
        this.setFlash()
        this.setHitbox()
    }

    setModel()
    {
        // Wobble and squash happen on a pivot at the base
        this.group = new THREE.Group()
        this.scene.add(this.group)

        this.model = this.resource.scene
        // About 1.6 units tall, a bit smaller than the baby robot that comes out
        this.model.scale.setScalar(this.config.hatch.boxScale)
        this.group.add(this.model)

        // Toon material, the texture keeps its baked shading
        this.model.traverse((child) =>
        {
            if(child.isMesh)
            {
                const original = child.material
                child.material = this.createMaterial(original.map)
                original.dispose()
                child.castShadow = true
                child.receiveShadow = true
            }
        })
    }

    // The texture is pure blue box and pure red ribbon: remap both to pastels
    createMaterial(map)
    {
        const palette = this.config.palette.giftBox
        const material = this.environment.createToonMaterial({ map, side: THREE.DoubleSide })

        material.onBeforeCompile = (shader) =>
        {
            shader.uniforms.uBoxColor = { value: new THREE.Color(palette.box) }
            shader.uniforms.uRibbonColor = { value: new THREE.Color(palette.ribbon) }

            shader.fragmentShader = shader.fragmentShader
                .replace(
                    '#include <common>',
                    `#include <common>
                    uniform vec3 uBoxColor;
                    uniform vec3 uRibbonColor;`
                )
                .replace(
                    '#include <map_fragment>',
                    `vec4 boxTexel = texture2D(map, vMapUv);
                    float ribbonMask = smoothstep(- 0.1, 0.1, boxTexel.r - boxTexel.b);
                    float bakedShade = smoothstep(0.02, 0.6, max(boxTexel.r, boxTexel.b));
                    diffuseColor.rgb *= mix(uBoxColor, uRibbonColor, ribbonMask) * mix(0.55, 1.0, bakedShade);`
                )
        }

        return material
    }

    // The baked clip unfolds the walls like petals
    setAnimation()
    {
        this.animation = {}
        this.animation.mixer = new THREE.AnimationMixer(this.model)
        this.animation.action = this.animation.mixer.clipAction(this.resource.animations[0])
        this.animation.action.setLoop(THREE.LoopOnce)
        this.animation.action.clampWhenFinished = true
        this.holdClosed()

        this.animation.mixer.addEventListener('finished', () =>
        {
            this.finish()
        })
    }

    // Hold the clip paused on its first frame: a closed box
    holdClosed()
    {
        this.animation.action.reset().play()
        this.animation.action.paused = true
        this.animation.mixer.update(0)
    }

    // The lid joint, lifted and spun on top of the clip
    setLid()
    {
        this.lid.joint = this.model.getObjectByName('pasted__giftTopJnt_081')
        this.lid.axis = new THREE.Vector3(0, 1, 0)
        this.lid.quaternion = new THREE.Quaternion()
    }

    // Short bright burst when the box opens: an additive sprite that blooms, not a light,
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
        this.flash.position.copy(this.topPoint)
        this.flash.scale.setScalar(5)
        this.flash.visible = false
        this.scene.add(this.flash)
    }

    setHitbox()
    {
        this.hitbox = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.9, 1.8), new THREE.MeshBasicMaterial({ visible: false }))
        this.hitbox.position.y = 0.95
        this.group.add(this.hitbox)
        this.hitboxList = [this.hitbox]
    }

    isTappable()
    {
        return this.state === 'idle' || this.state === 'charging'
    }

    // Each tap shakes harder, the last one opens the box
    tap()
    {
        if(!this.isTappable())
        {
            return false
        }

        if(this.charge >= this.config.hatch.taps)
        {
            return false
        }

        this.state = 'charging'
        this.charge++
        const taps = this.config.hatch.taps
        const strength = this.charge / taps

        // Shake: a few decaying swings, stronger with each tap
        gsap.killTweensOf(this.shake)
        const amplitude = 0.06 + strength * 0.16
        gsap.timeline()
            .to(this.shake, { angle: amplitude, squash: 0.12 * strength, duration: 0.06, ease: 'power2.out' })
            .to(this.shake, { angle: - amplitude * 0.8, duration: 0.09, ease: 'sine.inOut' })
            .to(this.shake, { angle: amplitude * 0.5, duration: 0.09, ease: 'sine.inOut' })
            .to(this.shake, { angle: 0, squash: 0, duration: 0.35, ease: 'elastic.out(1, 0.4)' })

        this.particles.emit('sparkles', this.topPoint, 6 + this.charge * 4)
        this.trigger('charge', [this.charge, taps])

        if(this.charge >= taps)
        {
            this.calls.push(gsap.delayedCall(0.25, () =>
            {
                this.open()
            }))
        }

        return true
    }

    // The 'Deploy egg' button: the same three taps, played for you
    autoOpen()
    {
        if(!this.isTappable())
        {
            return false
        }

        const remaining = this.config.hatch.taps - this.charge
        for(let i = 0; i < remaining; i++)
        {
            this.calls.push(gsap.delayedCall(i * this.config.hatch.autoTapInterval, () =>
            {
                this.tap()
            }))
        }
        return true
    }

    // Burst: walls unfold, lid flies, flash, confetti
    open()
    {
        this.state = 'opening'
        this.animation.action.reset().play()

        // Lid flies up and spins away
        gsap.fromTo(this.lid, { lift: 0, spin: 0 }, { lift: 28, spin: Math.PI * 3, duration: 0.9, ease: 'power2.out' })

        // Flash
        this.flash.visible = true
        gsap.timeline({ onComplete: () => this.hideFlash() })
            .to(this.flash.material, { opacity: 1, duration: 0.08, ease: 'power2.out' })
            .to(this.flash.material, { opacity: 0, duration: 0.7, ease: 'power2.in' })

        this.particles.emit('confetti', this.topPoint, 90)
        this.particles.emit('sparkles', this.topPoint, 30)
        this.trigger('open')
    }

    hideFlash()
    {
        this.flash.material.opacity = 0
        this.flash.visible = false
    }

    // Unfolded: shrink the petals away
    finish()
    {
        this.state = 'open'
        gsap.to(this.group.scale, {
            x: 0,
            y: 0,
            z: 0,
            duration: 0.45,
            delay: 0.6,
            ease: 'back.in(1.6)',
            onComplete: () =>
            {
                this.group.visible = false
                this.trigger('hatched')
            }
        })
    }

    // Already hatched in a previous visit
    skip()
    {
        this.state = 'open'
        this.group.visible = false
    }

    // Bring a fresh box back
    reset()
    {
        for(const call of this.calls)
        {
            call.kill()
        }
        this.calls.length = 0
        gsap.killTweensOf(this.group.scale)
        gsap.killTweensOf(this.shake)
        gsap.killTweensOf(this.lid)
        gsap.killTweensOf(this.flash.material)
        this.hideFlash()

        this.state = 'idle'
        this.charge = 0
        this.lid.lift = 0
        this.lid.spin = 0
        this.shake.angle = 0
        this.shake.squash = 0
        this.holdClosed()
        this.group.visible = true

        // Drop in from above
        this.group.scale.setScalar(1)
        this.group.position.y = 6
        gsap.to(this.group.position, { y: 0, duration: 0.9, ease: 'bounce.out' })
    }

    setHovered(hovered)
    {
        gsap.to(this.shake, { hover: hovered ? 1 : 0, duration: 0.2, overwrite: 'auto' })
    }

    update(delta)
    {
        if(!this.group.visible)
        {
            return
        }

        this.animation.mixer.update(delta)

        // Lid flight on top of the clip
        if(this.lid.lift > 0)
        {
            this.lid.joint.position.y += this.lid.lift
            this.lid.quaternion.setFromAxisAngle(this.lid.axis, this.lid.spin)
            this.lid.joint.quaternion.multiply(this.lid.quaternion)
        }

        // Idle wobble, impatient once charged, plus shake and squash
        const elapsed = this.time.elapsed * 0.001
        const restless = this.state === 'idle' || this.state === 'charging' ? 1 + this.charge * 0.8 : 0
        const wobble = Math.sin(elapsed * (2.2 + this.charge)) * 0.025 * restless
        const squash = this.shake.squash + this.shake.hover * 0.05 + Math.max(0, Math.sin(elapsed * 2.2 * 2)) * 0.015 * restless

        this.group.rotation.z = wobble + this.shake.angle
        this.group.rotation.x = Math.cos(elapsed * 1.7) * 0.012 * restless
        if(this.state !== 'open')
        {
            this.group.scale.set(1 + squash * 0.6, 1 - squash, 1 + squash * 0.6)
        }
    }
}
