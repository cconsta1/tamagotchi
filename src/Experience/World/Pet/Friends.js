import * as THREE from 'three'
import gsap from 'gsap'
import Experience from '../../Experience.js'
import EventEmitter from '../../Utils/EventEmitter.js'

// x across the play area. The second one only turns up when there is room
const SPOTS = [{ x: 0.11, turn: 0.45, wide: false }, { x: 0.89, turn: - 0.45, wide: true }]

// The last few robots it has been, small, watching from the hill
export default class Friends extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.scene = this.experience.scene
        this.stage = this.experience.world.stage
        this.config = this.experience.config.friends
        this.point = new THREE.Vector2()

        // Setup
        this.hidden = false
        this.friends = SPOTS.map((spot) => ({ ...spot, key: null, robot: null, size: { value: 0 }, wave: 0 }))
    }

    set(keys)
    {
        this.friends.forEach((friend, index) =>
        {
            const key = keys[index] ?? null
            if(friend.key === key)
            {
                return
            }
            friend.key = key
            if(!key)
            {
                this.remove(friend)
                return
            }

            if(!friend.robot)
            {
                friend.robot = this.experience.world.robots.createRobot()
                friend.robot.play('Idle')
                friend.robot.update(index * 0.8) // Out of step with each other
                this.scene.add(friend.robot.group)
            }
            friend.robot.setLook(...key.split('-'))
            this.grow(friend, this.hidden ? 0 : 1)
        })
        this.layout()
    }

    grow(friend, value)
    {
        gsap.killTweensOf(friend.size)
        gsap.to(friend.size, { value, duration: value ? 0.5 : 0.2, ease: value ? 'back.out(2)' : 'power2.in' })
    }

    remove(friend)
    {
        gsap.killTweensOf(friend.size)
        friend.robot?.destroy()
        friend.robot = null
    }

    layout()
    {
        const { play } = this.stage
        const width = play.right - play.left
        for(const friend of this.friends)
        {
            if(friend.robot)
            {
                const { group } = friend.robot
                this.stage.standOn(play.left + width * friend.x, this.config.z, group.position)
                group.rotation.y = friend.turn
                friend.shown = !friend.wide || width > this.config.wideStage
            }
        }
    }

    // Clear the hill for a storm
    setHidden(hidden)
    {
        this.hidden = hidden
        this.friends.forEach((friend) => friend.robot && this.grow(friend, hidden ? 0 : 1))
    }

    pick(x, y)
    {
        const { z, scale } = this.config
        const { x: atX, y: atY } = this.experience.camera.reach(x, y, z, this.point)
        for(const friend of this.friends)
        {
            if(friend.robot && friend.shown && !this.hidden)
            {
                const { position } = friend.robot.group
                if(Math.abs(atX - position.x) < scale * 1.7 && atY > position.y - 0.1 && atY < position.y + scale * 5)
                {
                    return friend
                }
            }
        }
        return null
    }

    tap(friend)
    {
        friend.wave = 2
        this.trigger('tap', [friend.key])
    }

    update(delta)
    {
        for(let i = 0; i < this.friends.length; i++)
        {
            const friend = this.friends[i]
            if(!friend.robot)
            {
                continue
            }
            friend.wave = Math.max(0, friend.wave - delta)
            friend.robot.group.visible = friend.shown && friend.size.value > 0.01
            friend.robot.group.scale.setScalar(this.config.scale * Math.max(friend.size.value, 0.0001))
            friend.robot.play(friend.wave > 0 ? 'Wave' : 'Idle')
            friend.robot.setExpression(friend.wave > 0 ? 'joy' : this.stage.sceneName === 'night' ? 'sleep' : 'happy')
            friend.robot.update(delta)
        }
    }

    destroy()
    {
        this.friends.forEach((friend) => this.remove(friend))
    }
}
