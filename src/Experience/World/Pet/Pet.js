import * as THREE from 'three'
import gsap from 'gsap'
import Experience from '../../Experience.js'
import EventEmitter from '../../Utils/EventEmitter.js'

const ONE_SHOTS = ['Jump', 'Yes', 'No', 'Wave', 'Punch', 'ThumbsUp', 'Dance', 'Death', 'Sitting', 'Standing', 'WalkJump']
const UP = new THREE.Vector3(0, 1, 0)

// The robot: model, animations, movement, head look, expressions, reactions
// Activities: hidden, idle, walk, emote, sit, sleep, stand, dead, controlled
export default class Pet extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.scene = this.experience.scene
        this.resources = this.experience.resources
        this.debug = this.experience.debug
        this.config = this.experience.config
        this.time = this.experience.time
        this.environment = this.experience.world.environment
        this.island = this.experience.world.island
        this.particles = this.experience.world.particles

        // Setup
        this.resource = this.resources.items.robotModel
        this.alive = true
        this.baseScale = this.config.stages[0].scale
        this.autonomous = false

        // Debug
        if(this.debug.active)
        {
            this.debugFolder = this.debug.ui.addFolder('Pet')
        }

        this.setModel()
        this.setBlobShadow()
        this.setFace()
        this.setAnimation()
        this.setHead()
        this.setGrounding()
        this.setHitboxes()
        this.setBrain()
    }

    setModel()
    {
        this.model = this.resource.scene
        this.model.scale.setScalar(this.baseScale)
        this.model.visible = false
        this.scene.add(this.model)

        // One toon material per GLB material, coloured from the palette
        const palette = this.config.palette.robot
        this.materials = {}
        this.baseColors = {}
        this.model.traverse((child) =>
        {
            if(child.isMesh)
            {
                const name = child.material.name
                if(!this.materials[name])
                {
                    this.materials[name] = this.environment.createToonMaterial({ color: palette[name] ?? child.material.color })
                    this.baseColors[name] = this.materials[name].color.clone()
                    child.material.dispose()
                }
                child.material = this.materials[name]
                child.castShadow = true
                child.receiveShadow = true
            }
        })

        // Ink outline, added after the material swap so it only sees the robot's own meshes
        this.experience.world.outline.add(this.model)

        this.measureHeight()

        // Powered down: 0 is alive colours, 1 is fully greyed out with the head dropped
        this.powerDown = { value: 0 }
        this.deadColor = new THREE.Color(this.config.palette.robotDead)
    }

    // Height at scale 1 in the rest pose, so other things (the egg) can be sized around the robot
    // Skinned bounds read the bone matrices, which are only filled once the skeleton updates
    measureHeight()
    {
        this.model.scale.setScalar(1)
        this.model.updateMatrixWorld(true)
        this.model.traverse((child) =>
        {
            if(child.isSkinnedMesh)
            {
                child.skeleton.update()
                child.boundingBox = null
            }
        })
        const box = new THREE.Box3().setFromObject(this.model)
        this.height = box.max.y - box.min.y
        this.model.scale.setScalar(this.baseScale)
    }

    // Hard-edged contact disc that follows the pet, under the real shadow
    // The disc is computed into a DataTexture (world classes stay off the DOM), with a 1.5 texel edge for antialiasing
    setBlobShadow()
    {
        const size = 64
        const data = new Uint8Array(size * size * 4)
        for(let y = 0; y < size; y++)
        {
            for(let x = 0; x < size; x++)
            {
                const distance = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2)
                const value = Math.round(THREE.MathUtils.clamp((1 - distance) * size / 3, 0, 1) * 255)
                data.fill(value, (y * size + x) * 4, (y * size + x) * 4 + 4)
            }
        }
        const alphaMap = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
        alphaMap.minFilter = THREE.LinearFilter
        alphaMap.magFilter = THREE.LinearFilter
        alphaMap.needsUpdate = true

        this.blobShadow = new THREE.Mesh(
            new THREE.PlaneGeometry(1, 1),
            new THREE.MeshBasicMaterial({
                color: this.config.palette.blobShadow,
                alphaMap,
                transparent: true,
                opacity: this.config.pet.blobShadowOpacity,
                depthWrite: false
            })
        )
        this.blobShadow.rotation.x = - Math.PI * 0.5
        this.blobShadow.position.y = 0.015
        this.blobShadow.visible = false
        this.scene.add(this.blobShadow)
    }

    // The face mesh carries the Angry, Surprised and Sad morph targets
    setFace()
    {
        this.face = this.model.getObjectByName('Head_4')
        this.expression = {
            targets: { sad: 0, angry: 0, surprised: 0 },
            indices: {
                sad: this.face.morphTargetDictionary.Sad,
                angry: this.face.morphTargetDictionary.Angry,
                surprised: this.face.morphTargetDictionary.Surprised
            }
        }
    }

    setAnimation()
    {
        this.animation = {}
        this.animation.mixer = new THREE.AnimationMixer(this.model)
        this.animation.current = null

        // One action per clip, emotes play once and hold their last frame
        this.animation.actions = {}
        for(const clip of this.resource.animations)
        {
            const action = this.animation.mixer.clipAction(clip)
            if(ONE_SHOTS.includes(clip.name))
            {
                action.setLoop(THREE.LoopOnce)
                action.clampWhenFinished = true
            }
            this.animation.actions[clip.name] = action
        }

        this.animation.mixer.addEventListener('finished', (event) =>
        {
            if(event.action === this.animation.current)
            {
                this.onAnimationFinished(event.action.getClip().name)
            }
        })

        // Debug
        if(this.debug.active)
        {
            const debugObject = { clip: 'Idle' }
            this.debugFolder
                .add(debugObject, 'clip', Object.keys(this.animation.actions))
                .onChange((name) =>
                {
                    this.fadeToAction(name)
                })
        }
    }

    // The skeleton has a bone named 'Head' (the mesh group with the same name became Head_1)
    setHead()
    {
        let skeleton = null
        this.model.traverse((child) =>
        {
            if(child.isSkinnedMesh && !skeleton)
            {
                skeleton = child.skeleton
            }
        })

        this.head = {
            bone: skeleton.getBoneByName('Head'),
            rest: new THREE.Quaternion(),
            yaw: 0,
            pitch: 0,
            weight: 0,
            target: new THREE.Vector3(),
            hasTarget: false
        }
        this.head.rest.copy(this.head.bone.quaternion)

        // Reused every frame
        this.temp = {
            vector: new THREE.Vector3(),
            vector2: new THREE.Vector3(),
            quaternion: new THREE.Quaternion(),
            quaternion2: new THREE.Quaternion(),
            parentQuaternion: new THREE.Quaternion(),
            axis: new THREE.Vector3()
        }
    }

    // Walking and Running swing the feet below the clip's floor line, and the pad stands
    // above the grass: the robot is lifted each frame just enough that no sole sinks in.
    // The feet are rigid meshes with 64 vertices each, cheap to scan
    setGrounding()
    {
        this.feet = []
        for(const name of ['FootL_1', 'FootR_1'])
        {
            const foot = this.model.getObjectByName(name)
            if(foot)
            {
                this.feet.push(foot)
            }
        }
        this.floor = 0
    }

    updateGrounding(delta)
    {
        // Step up onto the pad smoothly instead of popping
        const target = this.island.getFloorHeight(this.model.position.x, this.model.position.z)
        this.floor += (target - this.floor) * (1 - Math.exp(- delta * this.config.pet.floorSharpness))

        const vector = this.temp.vector
        let lowest = Infinity
        for(const foot of this.feet)
        {
            const position = foot.geometry.attributes.position
            for(let i = 0; i < position.count; i++)
            {
                vector.fromBufferAttribute(position, i).applyMatrix4(foot.matrixWorld)
                lowest = Math.min(lowest, vector.y)
            }
        }
        if(lowest === Infinity)
        {
            return
        }

        // Relative to the model's origin, so last frame's lift is not counted twice
        const sole = lowest - this.model.position.y
        this.model.position.y = this.floor + Math.max(0, - sole)
    }

    // Invisible shapes for clicks: a sphere that follows the head bone, a cylinder for the body
    // Sizes are in model units (the robot is 4.4 units tall at scale 1)
    setHitboxes()
    {
        const material = new THREE.MeshBasicMaterial({ visible: false })

        this.hitboxes = {}
        this.hitboxes.head = new THREE.Mesh(new THREE.SphereGeometry(1.45, 12, 8), material)
        this.hitboxes.body = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 2.7, 10), material)
        this.hitboxes.body.position.y = 1.35
        this.hitboxes.head.userData.part = 'head'
        this.hitboxes.body.userData.part = 'body'
        this.model.add(this.hitboxes.head, this.hitboxes.body)
        this.hitboxList = [this.hitboxes.head, this.hitboxes.body]

        // Point above the head for the speech bubble and hearts
        this.headAnchor = new THREE.Object3D()
        this.model.add(this.headAnchor)
    }

    setBrain()
    {
        this.brain = {
            activity: 'hidden',
            idleTimer: 0,
            target: new THREE.Vector3(),
            purpose: null,
            faceTarget: new THREE.Vector3(),
            hasFaceTarget: false,
            dustTimer: 0
        }
        this.hover = { value: 0 }
    }

    /**
     * Animation
     */
    fadeToAction(name, duration = this.config.pet.crossFade)
    {
        const next = this.animation.actions[name]
        const previous = this.animation.current

        // Loops already playing keep going
        if(previous === next && !ONE_SHOTS.includes(name))
        {
            return
        }

        if(previous && previous !== next)
        {
            previous.fadeOut(duration)
        }

        next
            .reset()
            .setEffectiveTimeScale(1)
            .setEffectiveWeight(1)
            .fadeIn(duration)
            .play()

        this.animation.current = next
    }

    onAnimationFinished(name)
    {
        const activity = this.brain.activity

        if(activity === 'emote')
        {
            this.setIdle()
            this.trigger('emoteDone', [name])
        }
        else if(activity === 'sit')
        {
            this.brain.activity = 'sleep'
            this.trigger('asleep')
        }
        else if(activity === 'stand')
        {
            this.setIdle()
        }
    }

    /**
     * Life
     */
    // Appear and stand still
    spawn()
    {
        this.alive = true
        gsap.killTweensOf(this.powerDown)
        this.powerDown.value = 0
        this.applyPowerDown()
        this.model.visible = true
        this.blobShadow.visible = true
        this.setIdle()
    }

    hide()
    {
        this.model.visible = false
        this.blobShadow.visible = false
        this.brain.activity = 'hidden'
        this.model.position.set(0, 0, 0)
        this.model.rotation.set(0, 0, 0)
        this.floor = 0
    }

    // The authored Death clip pulls the head and limbs off the body,
    // so slump into a seat instead, then grey out and drop the head
    die()
    {
        this.alive = false
        this.brain.activity = 'dead'
        this.brain.hasFaceTarget = false
        if(this.animation.current !== this.animation.actions.Sitting)
        {
            this.fadeToAction('Sitting', this.config.pet.emoteFade)
        }

        gsap.to(this.powerDown, {
            value: 1,
            duration: this.config.pet.deadFade,
            ease: 'power2.inOut',
            overwrite: true,
            onUpdate: () =>
            {
                this.applyPowerDown()
            }
        })
        this.particles.emit('dust', this.model.position, 8)
    }

    // Blend every robot material from its palette colour toward the dead grey
    applyPowerDown()
    {
        const amount = this.powerDown.value * this.config.pet.deadTint
        for(const name in this.materials)
        {
            this.materials[name].color.lerpColors(this.baseColors[name], this.deadColor, amount)
        }
    }

    // Size for a life stage, with a bouncy overshoot when growing
    setStageScale(scale, animate = false, ease = 'elastic.out(1, 0.45)')
    {
        gsap.killTweensOf(this, 'baseScale')

        if(animate)
        {
            gsap.to(this, { baseScale: scale, duration: ease.startsWith('back') ? 0.7 : 1.2, ease })
        }
        else
        {
            this.baseScale = scale
        }
    }

    /**
     * Behaviour
     */
    setIdle()
    {
        const range = this.config.pet.idleTime
        this.brain.activity = 'idle'
        this.brain.purpose = null
        this.brain.hasFaceTarget = false
        this.brain.idleTimer = range[0] + Math.random() * (range[1] - range[0])
        this.fadeToAction('Idle')
    }

    // Walk somewhere; 'arrive' fires with the purpose when there
    goTo(position, purpose = null)
    {
        if(!this.alive || this.brain.activity === 'hidden')
        {
            return
        }

        this.brain.target.set(position.x, 0, position.z)
        this.clampToIsland(this.brain.target)
        this.brain.purpose = purpose
        this.brain.activity = 'walk'
        this.fadeToAction('Walking')
    }

    // Play a one-shot, optionally turning to face a point
    playEmote(name, facePoint = null)
    {
        if(!this.alive)
        {
            return
        }

        this.brain.activity = 'emote'
        this.brain.purpose = null
        this.brain.hasFaceTarget = Boolean(facePoint)
        if(facePoint)
        {
            this.brain.faceTarget.copy(facePoint)
        }
        this.fadeToAction(name, this.config.pet.emoteFade)
    }

    // Sit down on the spot, sleep once seated
    sit()
    {
        this.brain.activity = 'sit'
        this.fadeToAction('Sitting', 0.5)
    }

    wake()
    {
        if(this.brain.activity === 'sleep' || this.brain.activity === 'sit')
        {
            this.brain.activity = 'stand'
            this.fadeToAction('Standing', 0.4)
        }
    }

    // Hand movement over to someone else (the mini-game)
    setControlled(controlled)
    {
        if(controlled)
        {
            this.brain.activity = 'controlled'
            this.brain.hasFaceTarget = false
        }
        else if(this.brain.activity === 'controlled')
        {
            this.setIdle()
        }
    }

    setLookTarget(point)
    {
        this.head.hasTarget = Boolean(point)
        if(point)
        {
            this.head.target.copy(point)
        }
    }

    // Squash a little while hovered
    setHovered(hovered)
    {
        gsap.to(this.hover, { value: hovered ? 1 : 0, duration: 0.25, ease: 'power2.out', overwrite: true })
    }

    // A squishy bounce when touched
    boop()
    {
        gsap.fromTo(this.hover, { value: 2.2 }, { value: 0, duration: 0.6, ease: 'elastic.out(1, 0.4)', overwrite: true })
    }

    clampToIsland(position)
    {
        const radius = this.island.walkRadius
        const length = Math.hypot(position.x, position.z)
        if(length > radius)
        {
            position.x *= radius / length
            position.z *= radius / length
        }
    }

    // Random spot on the island, not too close to where we stand
    pickWanderTarget(target)
    {
        for(let attempt = 0; attempt < 8; attempt++)
        {
            const angle = Math.random() * Math.PI * 2
            const distance = Math.sqrt(Math.random()) * this.island.walkRadius
            target.set(Math.cos(angle) * distance, 0, Math.sin(angle) * distance)
            if(target.distanceTo(this.model.position) > 2)
            {
                return target
            }
        }
        return target
    }

    /**
     * Update
     */
    updateBrain(delta)
    {
        const brain = this.brain

        // Wander when idle long enough
        if(brain.activity === 'idle' && this.autonomous)
        {
            brain.idleTimer -= delta
            if(brain.idleTimer <= 0)
            {
                this.goTo(this.pickWanderTarget(this.temp.vector2), 'wander')
            }
        }

        if(brain.activity === 'walk')
        {
            this.updateWalk(delta)
        }
        else if(brain.hasFaceTarget)
        {
            this.turnTowards(brain.faceTarget, delta)
        }
    }

    updateWalk(delta)
    {
        const position = this.model.position
        const target = this.brain.target
        const dx = target.x - position.x
        const dz = target.z - position.z
        const distance = Math.hypot(dx, dz)

        // Arrived
        if(distance < this.config.pet.arriveDistance * this.baseScale * 2)
        {
            const purpose = this.brain.purpose
            this.setIdle()
            this.trigger('arrive', [purpose])
            return
        }

        // Turn first, walk once roughly facing the target
        const angleLeft = this.turnTowards(target, delta)
        if(Math.abs(angleLeft) < 0.9)
        {
            const speed = this.config.pet.walkSpeed * this.baseScale * (1 - Math.abs(angleLeft) / 0.9)
            const step = Math.min(distance, speed * delta)
            position.x += Math.sin(this.model.rotation.y) * step
            position.z += Math.cos(this.model.rotation.y) * step
            this.clampToIsland(position)
        }

        // Dust puffs at the feet
        this.brain.dustTimer -= delta
        if(this.brain.dustTimer <= 0)
        {
            this.brain.dustTimer = this.config.pet.dustInterval
            this.particles.emit('dust', position, 2)
        }
    }

    // Smoothly rotate toward a point, returns the angle still to turn
    turnTowards(point, delta)
    {
        const desired = Math.atan2(point.x - this.model.position.x, point.z - this.model.position.z)
        let difference = desired - this.model.rotation.y
        difference = Math.atan2(Math.sin(difference), Math.cos(difference))

        this.model.rotation.y += difference * (1 - Math.exp(- this.config.pet.turnSpeed * delta))
        return difference
    }

    // Turn the head bone toward the look target, after the mixer has posed it
    updateHeadLook(delta)
    {
        const head = this.head
        const config = this.config.pet
        const temp = this.temp

        // How much to look: fully when idle, a bit when walking, barely during emotes
        const activity = this.brain.activity
        let weight = 0.2
        if(!head.hasTarget || !this.alive || activity === 'sleep' || activity === 'sit')
        {
            weight = 0
        }
        else if(activity === 'idle' || activity === 'controlled')
        {
            weight = 1
        }
        else if(activity === 'walk')
        {
            weight = 0.5
        }
        const ease = 1 - Math.exp(- config.lookSpeed * delta)
        head.weight += (weight - head.weight) * ease

        // Direction to the target in the pet's own frame
        head.bone.getWorldPosition(temp.vector)
        temp.vector.subVectors(head.target, temp.vector)
        temp.vector.applyAxisAngle(UP, - this.model.rotation.y)

        let yaw = Math.atan2(temp.vector.x, temp.vector.z)
        const pitch = Math.atan2(temp.vector.y, Math.hypot(temp.vector.x, temp.vector.z))

        // Too far behind: look ahead rather than snapping around
        if(Math.abs(yaw) > 2.2)
        {
            yaw = 0
        }

        const targetYaw = THREE.MathUtils.clamp(yaw, - config.lookYaw, config.lookYaw) * head.weight
        const targetPitch = THREE.MathUtils.clamp(pitch, - config.lookPitch, config.lookPitch) * head.weight
        head.yaw += (targetYaw - head.yaw) * ease
        head.pitch += (targetPitch - head.pitch) * ease

        // World space turn: yaw around up, pitch around the pet's side axis
        temp.axis.set(1, 0, 0).applyAxisAngle(UP, this.model.rotation.y)
        temp.quaternion.setFromAxisAngle(UP, head.yaw)
        // A powered down robot hangs its head forward
        temp.quaternion2.setFromAxisAngle(temp.axis, - head.pitch + this.powerDown.value * config.deadDroop)
        temp.quaternion.multiply(temp.quaternion2)

        // Convert into the bone's parent space and apply on top of the animated pose
        head.bone.parent.getWorldQuaternion(temp.parentQuaternion)
        temp.quaternion2.copy(temp.parentQuaternion).invert()
        temp.quaternion2.multiply(temp.quaternion).multiply(temp.parentQuaternion)
        head.rest.copy(head.bone.quaternion)
        head.bone.quaternion.premultiply(temp.quaternion2)
    }

    updateExpression(delta)
    {
        const influences = this.face.morphTargetInfluences
        const ease = 1 - Math.exp(- this.config.pet.expressionSpeed * delta)

        for(const name in this.expression.targets)
        {
            const index = this.expression.indices[name]
            influences[index] += (this.expression.targets[name] - influences[index]) * ease
        }
    }

    // Morph targets ease toward these, values from 0 to 1
    setMood(mood)
    {
        this.expression.targets.sad = mood.sad
        this.expression.targets.angry = mood.angry
        this.expression.targets.surprised = mood.surprised
    }

    // Gentle breathing and hover squash around the stage scale
    updateScale()
    {
        const breath = this.alive ? Math.sin(this.time.elapsed * 0.001 * this.config.pet.breathSpeed) * this.config.pet.breathAmount : 0
        const squash = this.hover.value * this.config.pet.hoverSquash
        const scale = this.baseScale

        this.model.scale.set(
            scale * (1 - breath * 0.5 + squash * 0.6),
            scale * (1 + breath - squash),
            scale * (1 - breath * 0.5 + squash * 0.6)
        )
    }

    // Hitbox and anchor follow the head bone, the blob shadow follows the feet
    updateAttachments()
    {
        this.head.bone.getWorldPosition(this.temp.vector)
        this.model.worldToLocal(this.temp.vector)
        this.hitboxes.head.position.set(this.temp.vector.x, this.temp.vector.y + 0.65, this.temp.vector.z)
        this.headAnchor.position.set(this.temp.vector.x, this.temp.vector.y + 2.2, this.temp.vector.z)

        this.blobShadow.position.x = this.model.position.x
        this.blobShadow.position.y = this.floor + 0.015
        this.blobShadow.position.z = this.model.position.z
        this.blobShadow.scale.setScalar(this.baseScale * this.config.pet.blobShadowSize)
    }

    update(delta)
    {
        if(!this.model.visible)
        {
            return
        }

        // Undo last frame's look so bones without animation tracks do not drift
        this.head.bone.quaternion.copy(this.head.rest)

        this.updateBrain(delta)
        this.animation.mixer.update(delta)
        this.updateScale()
        this.model.updateMatrixWorld()
        this.updateGrounding(delta)
        this.updateHeadLook(delta)
        this.updateExpression(delta)
        this.updateAttachments()
    }
}
