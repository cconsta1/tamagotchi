import * as THREE from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import Experience from '../../Experience.js'
import { createStickerMaterial } from '../Sticker.js'
import { createVinyl } from '../shapes.js'

const GREY = new THREE.Color('#9aa3b8')
const euler = new THREE.Euler()
const turn = new THREE.Quaternion()

// One robot: the animated model in the colours of a snack, the snack stuck on its chest,
// a hat, and a sticker for a face
export default class Robot
{
    constructor(kit)
    {
        this.experience = new Experience()
        this.kit = kit
        this.resources = this.experience.resources
        this.config = this.experience.config.robot

        // Setup
        this.body = null
        this.top = null
        this.hat = null
        this.current = null
        this.fade = 0 // How much of its colour has drained

        this.setModel()
        this.setFace()
        this.setPatch()
        this.setAnimations()
        this.setLook('none', 'none')
    }

    setModel()
    {
        this.source = this.resources.items.robot
        this.group = clone(this.source.scene)
        this.materials = { Main: createVinyl('#ffffff'), Grey: createVinyl('#ffffff') }
        this.colours = { Main: new THREE.Color(), Grey: new THREE.Color() }

        this.group.traverse((child) =>
        {
            if(!child.isMesh)
            {
                return
            }
            child.castShadow = child.receiveShadow = true
            child.frustumCulled = false // Bones move the hands out of their boxes

            // The stock eyes and brows only ever look angry. It gets a sticker face instead
            child.visible = child.material.name !== 'Black'
            child.material = this.materials[child.material.name] ?? this.materials.Grey
        })

        // Mounts in model units: the bones are a hundredth of that
        const mount = (parent) =>
        {
            const group = new THREE.Group()
            group.scale.setScalar(0.01)
            parent.add(group)
            return group
        }
        this.head = this.group.getObjectByName('Head')
        this.headRest = this.head.quaternion.clone()
        this.headMount = mount(this.head)
        this.bodyMount = mount(this.group.getObjectByName('Body'))
    }

    setFace()
    {
        this.faceMaterial = createStickerMaterial(this.resources.items['face-happy'].map)
        this.face = new THREE.Mesh(this.kit.faceGeometry, this.faceMaterial)
        this.face.position.set(0, this.config.face.y, 0)
        this.face.receiveShadow = true
        this.face.frustumCulled = false
        this.headMount.add(this.face)
    }

    setPatch()
    {
        this.patchMaterial = createStickerMaterial(this.resources.items.berry.map)
        this.patch = new THREE.Mesh(this.resources.items.berry.geometry, this.patchMaterial)
        this.patch.position.fromArray(this.config.patch.position)
        this.patch.rotation.set(- 0.06, 0, 0.12)
        this.patch.scale.setScalar(this.config.patch.scale)
        this.patch.frustumCulled = false
        this.patch.receiveShadow = true
        this.bodyMount.add(this.patch)
    }

    setAnimations()
    {
        this.mixer = new THREE.AnimationMixer(this.group)
        this.actions = {}
        for(const clip of this.source.animations)
        {
            this.actions[clip.name] = this.mixer.clipAction(clip)
        }
        for(const name of this.config.once)
        {
            this.actions[name].setLoop(THREE.LoopOnce)
            this.actions[name].clampWhenFinished = true
        }
    }

    /**
     * Dressing up
     */
    // body: colours and chest sticker. top: the hat
    setLook(body, top)
    {
        if(body !== this.body)
        {
            this.body = body
            const { main, trim } = this.config.looks[body]
            this.colours.Main.set(main)
            this.colours.Grey.set(trim)
            this.paint()

            this.patch.visible = body !== 'none'
            if(this.patch.visible)
            {
                const { map, geometry } = this.resources.items[body]
                this.patch.geometry = geometry
                this.patchMaterial.map = map
            }
        }
        if(top !== this.top)
        {
            this.top = top
            this.hat?.removeFromParent()
            this.hat = this.kit.hats[top].clone()
            this.hat.position.y = this.config.hatY
            this.hat.traverse((child) =>
            {
                child.castShadow = child.receiveShadow = true
            })
            this.headMount.add(this.hat)
        }
    }

    // Only the outline, for a look nobody has found yet
    setPlain(isPlain)
    {
        this.face.visible = !isPlain
        this.patch.visible = !isPlain && this.body !== 'none'
    }

    paint()
    {
        for(const name in this.materials)
        {
            this.materials[name].color.copy(this.colours[name]).lerp(GREY, this.fade)
        }
        this.patchMaterial.color.setScalar(1 - this.fade * 0.35)
    }

    setFade(value)
    {
        if(value !== this.fade)
        {
            this.fade = value
            this.paint()
        }
    }

    setFlash(value)
    {
        for(const name in this.materials)
        {
            this.materials[name].emissive.setScalar(value)
        }
    }

    setExpression(name)
    {
        this.faceMaterial.map = this.resources.items[`face-${name}`].map
    }

    /**
     * Moving
     */
    play(name, { fade = 0.2, speed = 1 } = {})
    {
        const action = this.actions[name]
        action.setEffectiveTimeScale(speed)
        if(this.current === name)
        {
            return
        }
        if(this.current && this.current !== name)
        {
            this.actions[this.current].fadeOut(fade)
        }
        action.reset().setEffectiveTimeScale(speed).setEffectiveWeight(1).fadeIn(this.current ? fade : 0).play()
        this.current = name
    }

    // Hold a clip at a point, 0 to 1
    pose(name, ratio)
    {
        this.play(name, { speed: 0 })
        this.actions[name].time = this.actions[name].getClip().duration * Math.min(ratio, 0.999)
    }

    // yaw and pitch turn the head on top of whatever the clip is doing
    update(delta, yaw = 0, pitch = 0)
    {
        this.head.quaternion.copy(this.headRest) // The mixer skips bones that have not moved
        this.mixer.update(delta)
        this.headRest.copy(this.head.quaternion)
        if(yaw || pitch)
        {
            this.head.quaternion.multiply(turn.setFromEuler(euler.set(pitch, yaw, 0)))
        }
    }

    destroy()
    {
        this.mixer.stopAllAction()
        this.mixer.uncacheRoot(this.group)
        this.group.removeFromParent()
        this.group.traverse((child) => child.skeleton?.dispose())
        for(const name in this.materials)
        {
            this.materials[name].dispose()
        }
        this.faceMaterial.dispose()
        this.patchMaterial.dispose()
    }
}
