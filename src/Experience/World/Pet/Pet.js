import * as THREE from 'three'
import gsap from 'gsap'
import Experience from '../../Experience.js'

export default class Pet
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.resources = this.experience.resources
        this.debug = this.experience.debug
        this.config = this.experience.config
        this.time = this.experience.time
        this.environment = this.experience.world.environment

        // Setup
        this.resource = this.resources.items.robotModel
        this.alive = true
        this.baseScale = this.config.stages[0].scale

        // Debug
        if(this.debug.active)
        {
            this.debugFolder = this.debug.ui.addFolder('Pet')
        }

        this.setModel()
        this.setBlobShadow()
        this.setFace()
        this.setAnimation()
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
        this.model.traverse((child) =>
        {
            if(child.isMesh)
            {
                const name = child.material.name
                if(!this.materials[name])
                {
                    this.materials[name] = this.environment.createToonMaterial({ color: palette[name] ?? child.material.color })
                    child.material.dispose()
                }
                child.material = this.materials[name]
                child.castShadow = true
                child.receiveShadow = true
            }
        })
    }

    // Soft dark disc that follows the pet, under the real shadow
    setBlobShadow()
    {
        const size = 128
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const context = canvas.getContext('2d')
        const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
        gradient.addColorStop(0, 'rgba(255, 255, 255, 1)')
        gradient.addColorStop(1, 'rgba(255, 255, 255, 0)')
        context.fillStyle = gradient
        context.fillRect(0, 0, size, size)

        this.blobShadow = new THREE.Mesh(
            new THREE.PlaneGeometry(1.8, 1.8),
            new THREE.MeshBasicMaterial({
                color: this.config.palette.blobShadow,
                alphaMap: new THREE.CanvasTexture(canvas),
                transparent: true,
                opacity: 0.35,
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
        this.animation.base = 'Walking'
        this.animation.current = null

        // One action per clip
        this.animation.actions = {}
        for(const clip of this.resource.animations)
        {
            this.animation.actions[clip.name] = this.animation.mixer.clipAction(clip)
        }

        // Emotes play once then hand back to the base loop
        this.animation.oneShots = ['Jump', 'Yes', 'No', 'Wave', 'Punch', 'ThumbsUp', 'Dance', 'Death', 'Sitting', 'Standing', 'WalkJump']
        for(const name of this.animation.oneShots)
        {
            this.animation.actions[name].setLoop(THREE.LoopOnce)
            this.animation.actions[name].clampWhenFinished = true
        }

        this.animation.mixer.addEventListener('finished', (event) =>
        {
            if(this.alive && event.action === this.animation.current)
            {
                this.fadeToAction(this.animation.base, this.config.pet.crossFade)
            }
        })

        // Debug
        if(this.debug.active)
        {
            const debugObject = { clip: this.animation.base }
            this.debugFolder
                .add(debugObject, 'clip', Object.keys(this.animation.actions))
                .onChange((name) =>
                {
                    this.fadeToAction(name, this.config.pet.crossFade)
                })
        }
    }

    fadeToAction(name, duration)
    {
        const next = this.animation.actions[name]
        const previous = this.animation.current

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

    // Appear on the floor and start the base loop
    spawn()
    {
        this.alive = true
        this.model.visible = true
        this.blobShadow.visible = true
        this.fadeToAction(this.animation.base, this.config.pet.crossFade)
    }

    hide()
    {
        this.model.visible = false
        this.blobShadow.visible = false
    }

    playEmote(name)
    {
        if(!this.alive)
        {
            return
        }

        this.fadeToAction(name, this.config.pet.emoteFade)
    }

    die()
    {
        this.alive = false
        this.fadeToAction('Death', this.config.pet.emoteFade)
    }

    // Size for a life stage, with a bouncy overshoot when growing
    setStageScale(scale, animate = false)
    {
        gsap.killTweensOf(this, 'baseScale')

        if(animate)
        {
            gsap.to(this, { baseScale: scale, duration: 1.2, ease: 'elastic.out(1, 0.45)' })
        }
        else
        {
            this.baseScale = scale
        }
    }

    // Morph targets ease toward these, values from 0 to 1
    setMood(mood)
    {
        this.expression.targets.sad = mood.sad
        this.expression.targets.angry = mood.angry
        this.expression.targets.surprised = mood.surprised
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

    // Gentle breathing: a slow squash and stretch around the base scale
    updateBreathing()
    {
        const breath = this.alive ? Math.sin(this.time.elapsed * 0.001 * this.config.pet.breathSpeed) * this.config.pet.breathAmount : 0
        this.model.scale.set(
            this.baseScale * (1 - breath * 0.5),
            this.baseScale * (1 + breath),
            this.baseScale * (1 - breath * 0.5)
        )
    }

    update(delta)
    {
        this.animation.mixer.update(delta)
        this.updateExpression(delta)
        this.updateBreathing()

        // Blob shadow follows on the ground
        this.blobShadow.position.x = this.model.position.x
        this.blobShadow.position.z = this.model.position.z
    }
}
