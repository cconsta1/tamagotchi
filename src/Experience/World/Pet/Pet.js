import * as THREE from 'three'
import gsap from 'gsap'
import Experience from '../../Experience.js'
import EventEmitter from '../../Utils/EventEmitter.js'

const { clamp } = THREE.MathUtils

// The pet: where the robot is, what it is up to and how it feels about it.
// Robot.js does the moving parts
export default class Pet extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.scene = this.experience.scene
        this.stage = this.experience.world.stage
        this.config = this.experience.config.pet

        // Setup
        this.x = 0
        this.y = 0 // Above the grass
        this.velocityX = 0
        this.velocityY = 0
        this.activity = 'hidden' // hidden, idle, walk, air, held, sleep, dead
        this.purpose = null
        this.goal = 0
        this.idleTimer = 2
        this.blinkTimer = 2
        this.faceTimer = 0
        this.forcedFace = 'happy'
        this.currentFace = ''
        this.sad = false
        this.talkTimer = 0
        this.autonomous = false
        this.locked = false
        this.growth = { value: 0 } // Stage scale, tweened
        this.squash = { value: 0 }
        this.flash = { value: 0 }
        this.stand = { value: 1 } // 0 when it has come unstuck and lies flat
        this.watch = new THREE.Vector2()
        this.gaze = new THREE.Vector2()
        this.gesture = { name: null, timer: 0 } // A clip that plays over idling

        this.setRobot()
    }

    // Origin at the soles: squash and lean happen on the group around the model
    setRobot()
    {
        this.robot = this.experience.world.robots.createRobot()
        this.robot.group.scale.setScalar(this.config.modelScale)
        this.group = new THREE.Group()
        this.group.add(this.robot.group)
        this.group.visible = false
        this.scene.add(this.group)
        this.robot.play('Idle')
    }

    setLook(body, top)
    {
        this.robot.setLook(body, top)
    }

    /**
     * Where it is
     */
    get size()
    {
        return this.growth.value
    }

    // Middle of the body, in the world
    get middleY()
    {
        return this.group.position.y + this.config.height * (this.activity === 'dead' ? 0.2 : 0.5) * this.size
    }

    get headY()
    {
        return this.group.position.y + this.config.height * this.size
    }

    get radius()
    {
        return this.config.radius * this.size
    }

    isNear(x, y, reach = this.config.reach)
    {
        return this.activity !== 'hidden' && Math.hypot(x - this.x, y - this.middleY) < reach * Math.max(this.size, 0.85)
    }

    /**
     * Hand
     */
    pick(x, y)
    {
        if(this.activity === 'hidden' || this.locked)
        {
            return null
        }

        // On its back it is wide and low
        const { height } = this.config
        const lying = this.activity === 'dead'
        const width = (lying ? height * 0.65 : height * 0.42) * this.size
        const top = (lying ? height * 0.4 : height * 1.12) * this.size
        const above = y - this.group.position.y
        return Math.abs(x - this.x) < width && above > - 0.25 && above < Math.max(top, 0.9) ? this : null
    }

    drag(item, x, y, isTouch, delta)
    {
        if(this.activity === 'sleep' || this.activity === 'dead')
        {
            this.trigger('rub', [Math.hypot(x - this.watch.x, y - this.watch.y)])
            return
        }

        if(this.activity !== 'held')
        {
            this.activity = 'held'
            this.purpose = null
            this.trigger('lift')
        }

        // Carried by the head
        const blend = 1 - Math.exp(- delta * 16)
        const targetY = y - this.config.height * 0.8 * this.size - this.stage.groundAt(this.x)
        const moveX = (clamp(x, this.stage.play.left + 0.8, this.stage.play.right - 0.8) - this.x) * blend
        this.velocityX += (moveX / Math.max(delta, 0.001) - this.velocityX) * 0.25
        this.x += moveX
        this.y += (Math.max(0, targetY) - this.y) * blend
    }

    release(item, x, y, velocityX, velocityY)
    {
        if(this.activity === 'held')
        {
            this.activity = 'air'
            this.velocityX = clamp(velocityX * 0.5, - 7, 7)
            this.velocityY = clamp(velocityY * 0.5, - 6, 9)
            this.trigger('letGo')
        }
    }

    tap(item, x, y)
    {
        this.trigger('poke', [x, y])
    }

    /**
     * Doing things
     */
    show(scale)
    {
        this.group.visible = true
        this.activity = 'idle'
        this.x = 0
        this.y = 0
        gsap.killTweensOf(this.growth)
        gsap.fromTo(this.growth, { value: 0.001 }, { value: scale, duration: 0.7, ease: 'back.out(2.2)' })
    }

    setSize(scale)
    {
        gsap.killTweensOf(this.growth)
        gsap.to(this.growth, { value: scale, duration: 0.8, ease: 'elastic.out(1, 0.5)' })
    }

    hop(speed = 5, velocityX = 0)
    {
        if(this.activity === 'held' || this.activity === 'hidden' || this.activity === 'dead')
        {
            return
        }
        this.activity = 'air'
        this.velocityY = speed
        this.velocityX = velocityX
        this.y = Math.max(this.y, 0.01)
    }

    goTo(x, purpose)
    {
        if(this.activity === 'held' || this.activity === 'sleep' || this.activity === 'dead')
        {
            return
        }
        const range = this.stage.getWalkRange()
        this.goal = clamp(x, - range, range)
        this.purpose = purpose
        if(this.activity !== 'air')
        {
            this.activity = 'walk'
        }
    }

    stop()
    {
        this.purpose = null
        if(this.activity === 'walk')
        {
            this.activity = 'idle'
        }
    }

    squish(amount = 1)
    {
        gsap.killTweensOf(this.squash)
        gsap.fromTo(this.squash, { value: amount * 0.24 }, { value: 0, duration: 0.8, ease: 'elastic.out(1.1, 0.35)' })
    }

    blaze(duration = 0.5)
    {
        gsap.killTweensOf(this.flash)
        gsap.fromTo(this.flash, { value: 0.9 }, { value: 0, duration, ease: 'power2.in' })
    }

    setFace(name, seconds)
    {
        this.forcedFace = name
        this.faceTimer = seconds
    }

    say(seconds = 0.5)
    {
        this.talkTimer = seconds
    }

    // Plays when it is standing around, and gives way to anything else
    act(name, seconds)
    {
        this.gesture.name = name
        this.gesture.timer = seconds
    }

    // The bigger the news, the bigger the dance
    cheer(seconds = 0.9)
    {
        this.act(seconds > 1.3 ? 'Dance' : seconds > 0.75 ? 'Wave' : 'ThumbsUp', Math.max(seconds * 1.4, 1.1))
        this.setFace('joy', seconds)
    }

    nod(seconds)
    {
        this.act('Yes', seconds)
    }

    sleep()
    {
        this.activity = 'sleep'
        this.purpose = null
        this.y = 0
        this.faceTimer = 0
        this.gesture.timer = 0
        this.squish(0.6)
    }

    wake()
    {
        if(this.activity === 'sleep')
        {
            this.activity = 'idle'
            this.squish(0.8)
        }
    }

    // The glue gives out: it falls flat and the colour drains
    unstick()
    {
        this.activity = 'dead'
        this.purpose = null
        this.y = 0
        gsap.killTweensOf(this.stand)
        gsap.to(this.stand, { value: 0, duration: 0.9, ease: 'power1.in' })
    }

    // Each rub presses it back up a little, amount 0 to 1
    press(amount)
    {
        gsap.killTweensOf(this.stand)
        gsap.to(this.stand, { value: amount, duration: 0.4, ease: 'back.out(2)' })
        this.squish(0.5)
        if(amount >= 1)
        {
            this.activity = 'idle'
        }
    }

    layout()
    {
        const range = this.stage.getWalkRange()
        this.x = clamp(this.x, - range, range)
        this.goal = clamp(this.goal, - range, range)
    }

    /**
     * Frame
     */
    update(delta)
    {
        if(this.activity === 'hidden')
        {
            return
        }

        this.updateMove(delta)
        this.updateFace(delta)
        this.updatePose(delta)
        this.robot.update(delta, this.gaze.x, this.gaze.y)
    }

    updateMove(delta)
    {
        if(this.activity === 'idle' && this.autonomous)
        {
            this.idleTimer -= delta
            if(this.idleTimer <= 0)
            {
                const [min, max] = this.config.idleTime
                this.idleTimer = min + Math.random() * (max - min)
                this.goTo((Math.random() * 2 - 1) * this.stage.getWalkRange(), 'wander')
            }
        }
        else if(this.activity === 'walk')
        {
            const distance = this.goal - this.x
            const speed = this.config.walkSpeed * (this.purpose === 'wander' ? 0.6 : 1.7)
            const step = Math.min(Math.abs(distance), speed * delta)
            this.velocityX = Math.sign(distance) * speed
            this.x += Math.sign(distance) * step
            if(Math.abs(distance) < 0.05)
            {
                const purpose = this.purpose
                this.activity = 'idle'
                this.purpose = null
                this.trigger('arrive', [purpose])
            }
        }
        else if(this.activity === 'air')
        {
            this.velocityY -= 16 * delta
            this.y += this.velocityY * delta
            const range = this.stage.getWalkRange()
            this.x = clamp(this.x + this.velocityX * delta, - range, range)
            if(this.y <= 0)
            {
                const speed = - this.velocityY
                this.y = 0
                this.velocityX = 0
                this.velocityY = 0
                this.activity = this.purpose ? 'walk' : 'idle'
                this.squish(Math.min(1.4, speed * 0.14))
                this.trigger('land', [speed])
            }
        }
    }

    updateFace(delta)
    {
        this.faceTimer = Math.max(0, this.faceTimer - delta)
        this.talkTimer = Math.max(0, this.talkTimer - delta)
        this.blinkTimer -= delta
        if(this.blinkTimer < - 0.12)
        {
            const [min, max] = this.config.blinkTime
            this.blinkTimer = min + Math.random() * (max - min)
        }

        let face = 'happy'
        if(this.activity === 'dead')
        {
            face = 'flat'
        }
        else if(this.activity === 'held')
        {
            face = 'wow'
        }
        else if(this.faceTimer > 0)
        {
            face = this.forcedFace
        }
        else if(this.activity === 'sleep')
        {
            face = 'sleep'
        }
        else if(this.talkTimer > 0 && Math.sin(this.talkTimer * 38) > 0)
        {
            face = 'talk'
        }
        else if(this.sad)
        {
            face = 'sad'
        }
        else if(this.blinkTimer < 0)
        {
            face = 'blink'
        }

        if(face !== this.currentFace)
        {
            this.currentFace = face
            this.robot.setExpression(face)
        }

        // The head turns toward whatever it is watching
        const { look } = this.config
        const dx = this.watch.x - this.x
        const dy = this.watch.y - this.headY + 0.7 * this.size
        const awake = this.activity !== 'sleep' && this.activity !== 'dead' && this.activity !== 'walk'
        const blend = 1 - Math.exp(- delta * 7)
        this.gaze.x += ((awake ? clamp(dx * 0.28, - look[0], look[0]) : 0) - this.gaze.x) * blend
        this.gaze.y += ((awake ? clamp(- dy * 0.2, - look[1], look[1]) : 0) - this.gaze.y) * blend
    }

    // Pick the clip that fits what it is doing
    updateClip(delta)
    {
        const { activity, robot, gesture } = this
        gesture.timer = Math.max(0, gesture.timer - delta)
        if(activity === 'dead' || this.stand.value < 0.98)
        {
            robot.pose('Death', 1 - this.stand.value)
        }
        else if(activity === 'sleep')
        {
            robot.play('Sitting', { fade: 0.35 })
        }
        else if(activity === 'held')
        {
            robot.play('Running', { speed: 1.5 }) // Legs going nowhere
        }
        else if(activity === 'air')
        {
            robot.play('Jump', { fade: 0.08, speed: 1.1 })
        }
        else if(activity === 'walk')
        {
            const wandering = this.purpose === 'wander'
            robot.play(wandering ? 'Walking' : 'Running', { speed: wandering ? 1 : 1.15 })
        }
        else
        {
            robot.play(gesture.timer > 0 ? gesture.name : 'Idle')
        }
    }

    updatePose(delta)
    {
        this.updateClip(delta)

        const { activity, group } = this
        group.position.set(this.x, this.stage.groundAt(this.x) + this.y, 0)

        // Squash, and stretch in the air
        const stretch = activity === 'air' ? clamp(Math.abs(this.velocityY) * 0.012, 0, 0.12) : activity === 'held' ? 0.05 : 0
        const flat = this.squash.value - stretch
        const size = Math.max(this.growth.value, 0.0001)
        group.scale.set(size * (1 + flat * 0.7), size * Math.max(0.3, 1 - flat), size * (1 + flat * 0.7))

        // Face the way it walks, and swing from the hand that holds it
        const swinging = activity === 'held' || activity === 'air'
        const facing = activity === 'walk' ? Math.sign(this.velocityX) * 1.05 : activity === 'dead' ? - 0.9 : this.gaze.x * 0.45
        const lean = swinging ? clamp(- this.velocityX * 0.05, - 0.5, 0.5) : 0
        const blend = 1 - Math.exp(- delta * 10)
        group.rotation.y += (facing - group.rotation.y) * blend
        group.rotation.z += (lean - group.rotation.z) * blend

        this.robot.setFlash(this.flash.value)
        this.robot.setFade((1 - this.stand.value) * 0.8)
    }

    destroy()
    {
        gsap.killTweensOf([this.growth, this.squash, this.flash, this.stand])
        this.robot.destroy()
        this.scene.remove(this.group)
    }
}
