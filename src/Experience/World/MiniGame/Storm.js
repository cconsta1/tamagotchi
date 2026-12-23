import * as THREE from 'three'
import gsap from 'gsap'
import Experience from '../../Experience.js'
import EventEmitter from '../../Utils/EventEmitter.js'
import { art, ITEM_BOX, STORM_BOX } from '../../Art/Art.js'
import { createArtPlane, createShadowMaterial, createStickerMaterial } from '../Sticker.js'

const DROPS = 10

// A grumpy cloud moves in. The pet shouts, the shouts turn into letters,
// and you throw the letters at the cloud until it cheers up
export default class Storm extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.scene = this.experience.scene
        this.resources = this.experience.resources
        this.stage = this.experience.world.stage
        this.words = this.experience.world.words
        this.pet = this.experience.world.pet
        this.config = this.experience.config.storm

        // Setup
        this.phase = 'intro' // intro, play, done
        this.clock = 0
        this.health = this.config.health
        this.score = 0
        this.hits = 0
        this.combo = 0
        this.bestCombo = 0
        this.comboTimer = 0
        this.shoutTimer = 0.2
        this.dropTimer = 1.5
        this.hurt = 0
        this.wave = 0
        this.entrance = { value: 0 }
        this.hud = { score: 0, health: 1, time: 1, seconds: this.config.duration, multiplier: 1 }
        this.hudArguments = [this.hud] // Reused, the HUD updates every frame
        this.target = { x: 0, y: 0, radius: 0 }

        this.setCloud()
        this.setDrops()
        this.setWords()

        gsap.to(this.entrance, { value: 1, duration: this.config.intro, ease: 'back.out(1.4)' })
    }

    setCloud()
    {
        const unit = this.experience.config.stage.artUnit
        this.plane = createArtPlane(STORM_BOX, unit)
        const map = this.resources.items['storm-grumpy'].map
        this.material = createStickerMaterial(map)
        this.shade = createShadowMaterial(map)
        this.cloud = new THREE.Group()
        const mesh = new THREE.Mesh(this.plane, this.material)
        const shadow = new THREE.Mesh(this.plane, this.shade)
        shadow.position.z = - 0.05
        this.cloud.add(mesh, shadow)
        this.cloud.position.set(0, this.stage.screen.top + 3, - 3)
        this.scene.add(this.cloud)
    }

    setDrops()
    {
        this.dropPlane = createArtPlane(ITEM_BOX, this.experience.config.stage.artUnit)
        this.dropMaterial = createStickerMaterial(this.resources.items.drop.map)
        this.drops = []
        for(let i = 0; i < DROPS; i++)
        {
            const mesh = new THREE.Mesh(this.dropPlane, this.dropMaterial)
            mesh.scale.setScalar(0.42)
            mesh.visible = false
            this.scene.add(mesh)
            this.drops.push(mesh)
        }
    }

    // Borrow the word physics: lighter gravity, and the cloud is the thing to hit
    setWords()
    {
        this.words.gravity = this.config.gravity
        this.words.target = this.target
        this.words.inFront = true
        this.pet.locked = true // Fingers are for the words now

        this.words.on('throw.storm', (body) =>
        {
            this.steer(body)
        })
        this.words.on('hit.storm', (body) =>
        {
            this.hit(body)
        })
    }

    /**
     * Throwing
     */
    // Upward throws bend toward the cloud, so a thumb flick is enough
    steer(body)
    {
        const speed = Math.hypot(body.velocityX, body.velocityY)
        if(body.velocityY < 2 || speed < 3)
        {
            return
        }

        const strong = Math.max(speed, 11)
        const dx = this.target.x - body.x
        const dy = this.target.y - body.y + 0.6
        const distance = Math.hypot(dx, dy) || 1
        const { aim } = this.config
        body.velocityX = (body.velocityX / speed * (1 - aim) + dx / distance * aim) * strong
        body.velocityY = (body.velocityY / speed * (1 - aim) + dy / distance * aim) * strong
        this.words.limit(body)
    }

    // Tap or Space: a straight lob, good enough to play without dragging
    lob(body)
    {
        if(this.phase !== 'play')
        {
            return
        }
        const dx = this.target.x - body.x
        const dy = Math.max(1, this.target.y - body.y)
        const flight = 0.62
        body.velocityX = dx / flight + (Math.random() - 0.5) * 2
        body.velocityY = dy / flight + this.config.gravity * flight * 0.5
        body.spin = (Math.random() - 0.5) * 6
        body.thrown = 1.6
        this.words.limit(body)
        this.trigger('lob', [body])
    }

    hit(body)
    {
        if(this.phase !== 'play')
        {
            return
        }

        this.hits++
        this.combo = this.comboTimer > 0 ? this.combo + 1 : 1
        this.bestCombo = Math.max(this.bestCombo, this.combo)
        this.comboTimer = this.config.comboWindow
        this.score += this.config.points * this.getMultiplier()
        this.health--
        this.hurt = 0.4
        this.material.uniforms.uMap.value = this.resources.items['storm-hurt'].map
        this.words.dissolve(body)
        this.trigger('hit', [body.x, body.y, this.combo])

        if(this.health <= 0)
        {
            this.finish(true)
        }
    }

    getMultiplier()
    {
        return Math.min(this.config.maxMultiplier, 1 + Math.floor((this.combo - 1) / 2))
    }

    /**
     * Round
     */
    finish(won)
    {
        this.phase = 'done'
        this.target.radius = 0
        const left = Math.max(0, this.config.duration - this.clock)
        const bonus = won ? Math.round(left) * this.config.timeBonus : 0
        this.score += bonus
        this.material.uniforms.uMap.value = this.resources.items[won ? 'storm-glad' : 'storm-grumpy'].map
        this.trigger('end', [{ won, score: this.score, hits: this.hits, combo: this.bestCombo, bonus }])
    }

    update(delta)
    {
        this.updateCloud(delta)
        this.updateDrops(delta)

        if(this.phase === 'intro' && this.entrance.value > 0.95)
        {
            this.phase = 'play'
            this.trigger('start')
        }
        if(this.phase !== 'play')
        {
            return
        }

        this.clock += delta
        this.comboTimer = Math.max(0, this.comboTimer - delta)
        if(this.comboTimer === 0)
        {
            this.combo = 0
        }

        // The pet shouts on the beat, as long as there is room
        this.shoutTimer -= delta
        if(this.shoutTimer <= 0)
        {
            this.shoutTimer = this.config.shoutEvery
            if(this.words.count() < this.config.maxWords)
            {
                this.trigger('shout')
            }
        }

        this.dropTimer -= delta
        if(this.dropTimer <= 0)
        {
            const [slow, fast] = this.config.dropEvery
            this.dropTimer = slow + (fast - slow) * Math.min(1, this.clock / this.config.duration)
            this.rain()
        }

        this.updateHud()
        if(this.clock >= this.config.duration)
        {
            this.finish(false)
        }
    }

    updateCloud(delta)
    {
        const { play, screen } = this.stage
        this.wave += delta * (0.8 + (1 - this.health / this.config.health) * 0.9)
        const range = Math.max(0.2, play.right - 1.9)
        const gone = this.phase === 'done' ? 0.25 : 1
        const x = Math.sin(this.wave) * range * gone
        const y = play.top - 2.25 + Math.sin(this.wave * 2.3) * 0.22
        this.cloud.position.x += (x - this.cloud.position.x) * (1 - Math.exp(- delta * 6))
        this.cloud.position.y = screen.top + 3 + (y - screen.top - 3) * this.entrance.value

        this.hurt = Math.max(0, this.hurt - delta)
        const jolt = this.hurt * 2.5
        this.cloud.rotation.z = Math.sin(this.hurt * 60) * jolt * 0.12
        this.cloud.scale.set(1 + jolt * 0.14, 1 - jolt * 0.16, 1)
        this.material.uniforms.uFlash.value = Math.max(0, this.hurt - 0.25) * 5
        if(this.hurt === 0 && this.phase === 'play')
        {
            this.material.uniforms.uMap.value = this.resources.items['storm-grumpy'].map
        }

        this.target.x = this.cloud.position.x
        this.target.y = this.cloud.position.y
        this.target.radius = this.phase === 'play' ? this.config.hitRadius : 0
    }

    rain()
    {
        const drop = this.drops.find((mesh) => !mesh.visible)
        if(drop)
        {
            drop.visible = true
            drop.position.set(this.cloud.position.x + (Math.random() - 0.5) * 2.4, this.cloud.position.y - 1, 6)
        }
    }

    // Rain washes letters away, so throw them while they are fresh
    updateDrops(delta)
    {
        for(let i = 0; i < this.drops.length; i++)
        {
            const drop = this.drops[i]
            if(!drop.visible)
            {
                continue
            }

            drop.position.y -= this.config.dropSpeed * delta
            const { x, y } = drop.position
            if(y < this.stage.groundAt(x))
            {
                drop.visible = false
                this.trigger('splash', [x, y, null])
                continue
            }
            for(let j = 0; j < this.words.bodies.length; j++)
            {
                const body = this.words.bodies[j]
                if(body.life > 0 && !body.held && body.thrown === 0 && Math.abs(x - body.x) < body.halfWidth && Math.abs(y - body.y) < body.halfHeight + 0.2)
                {
                    drop.visible = false
                    this.words.dissolve(body)
                    this.trigger('splash', [x, y, body])
                    break
                }
            }
        }
    }

    updateHud()
    {
        this.hud.score = this.score
        this.hud.health = this.health / this.config.health
        this.hud.time = 1 - this.clock / this.config.duration
        this.hud.seconds = Math.ceil(this.config.duration - this.clock)
        this.hud.multiplier = this.combo ? this.getMultiplier() : 1
        this.trigger('hud', this.hudArguments)
    }

    destroy()
    {
        gsap.killTweensOf(this.entrance)
        this.words.off('throw.storm')
        this.words.off('hit.storm')
        this.words.gravity = this.experience.config.words.gravity
        this.words.target = null
        this.words.inFront = false
        this.pet.locked = false
        this.scene.remove(this.cloud)
        for(const drop of this.drops)
        {
            this.scene.remove(drop)
        }
        this.plane.dispose()
        this.material.dispose()
        this.shade.dispose()
        this.dropPlane.dispose()
        this.dropMaterial.dispose()
    }
}
