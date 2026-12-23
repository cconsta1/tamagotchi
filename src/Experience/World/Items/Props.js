import gsap from 'gsap'
import Experience from '../../Experience.js'
import EventEmitter from '../../Utils/EventEmitter.js'
import { art } from '../../Art/Art.js'
import Sticker from '../Sticker.js'

const DEPTHS = { cloud: - 8, moon: - 7, friend: - 5, food: - 1 }

// Stickers stuck on the world: snacks waiting to be eaten, the moon, and the clouds.
// Everything here can be peeled off again and stuck somewhere else
export default class Props extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.stage = this.experience.world.stage
        this.time = this.experience.time

        // Setup
        this.items = []
        this.thought = null
        this.hidden = false
        this.config = this.experience.config.friends
        this.resources = this.experience.resources
        this.destroyed = false
        this.friends = [
            { key: null, item: null, drawing: null, x: 0.15, turn: 0.05, wide: false },
            { key: null, item: null, drawing: null, x: 0.84, turn: - 0.06, wide: true }
        ]

        this.setClouds()
    }

    setClouds()
    {
        this.addCloud(0.16, 0.36, 1.5, - 0.08)
        this.addCloud(0.87, 0.2, 1.05, 0.07)
    }

    // Clouds remember where they are as a fraction of the play area, so they survive a rotation
    addCloud(x, y, scale, rotation)
    {
        const item = { kind: 'cloud', name: 'cloud', sticker: new Sticker('cloud', art.item('cloud'), { scale }), fractionX: x, fractionY: y, rotation }
        this.items.push(item)
        this.put(item, - 8)
        return item
    }

    // A sticker from the sheet, stuck here for good (or until eaten)
    add(kind, sticker, x, y, scale)
    {
        const { play } = this.stage
        const item = { kind, name: sticker.name, sticker, fractionX: (x - play.left) / (play.right - play.left), fractionY: (play.top - y) / (play.top - play.bottom), rotation: sticker.group.rotation.z * 0.5 }
        sticker.setScale(scale)
        this.items.push(item)
        this.put(item, DEPTHS[kind])
        sticker.slap(item.rotation)
        return item
    }

    /**
     * Friends: the last few pets it has been, watching from the hill
     */
    setFriends(keys)
    {
        for(let i = 0; i < this.friends.length; i++)
        {
            const friend = this.friends[i]
            const key = keys[i] ?? null
            if(friend.key !== key)
            {
                friend.key = key
                this.drawFriend(friend, key)
            }
        }
    }

    async drawFriend(friend, key)
    {
        const [body, top] = key ? key.split('-') : []
        const drawing = key ? await this.resources.draw(art.portrait(body, top), 512) : null

        // Torn down or replaced while drawing
        if(this.destroyed || friend.key !== key)
        {
            this.resources.disposeItem(drawing)
            return
        }

        this.removeFriend(friend)
        if(drawing)
        {
            const { scale } = this.config
            const sticker = new Sticker(key, art.portrait(body, top), { scale, map: drawing.map })
            friend.drawing = drawing
            friend.item = { kind: 'friend', name: key, sticker, fractionX: friend.x, fractionY: 0, rotation: friend.turn, standing: true, wide: friend.wide }
            this.items.unshift(friend.item)
            this.put(friend.item, - 5)
            this.hidden ? sticker.setScale(0) : sticker.appear(scale)
        }
    }

    removeFriend(friend)
    {
        if(friend.item)
        {
            this.remove(friend.item)
            friend.item.sticker.destroy()
            this.resources.disposeItem(friend.drawing)
            friend.item = friend.drawing = null
        }
    }

    put(item, z = item.sticker.group.position.z)
    {
        const { play } = this.stage
        item.sticker.group.visible = !item.wide || play.right - play.left > this.config.wideStage

        // Friends stand on the grass until somebody moves them
        if(item.standing)
        {
            const x = play.left + (play.right - play.left) * item.fractionX
            item.sticker.place(x, this.stage.groundAt(x) + this.config.stand, z, item.rotation)
            return
        }
        item.sticker.place(
            play.left + (play.right - play.left) * item.fractionX,
            play.top - (play.top - play.bottom) * item.fractionY,
            z,
            item.rotation
        )
    }

    // Clear the sky for a storm
    setHidden(hidden)
    {
        this.hidden = hidden
        for(const { sticker } of this.items)
        {
            hidden ? sticker.vanish() : sticker.appear(sticker.scale)
        }
    }

    layout()
    {
        for(const item of this.items)
        {
            if(!item.sticker.held)
            {
                this.put(item)
            }
        }
    }

    find(kind)
    {
        for(let i = 0; i < this.items.length; i++)
        {
            if(this.items[i].kind === kind)
            {
                return this.items[i]
            }
        }
        return null
    }

    /**
     * Hand
     */
    pick(x, y)
    {
        if(this.hidden)
        {
            return null
        }
        for(let i = this.items.length - 1; i >= 0; i--)
        {
            if(this.items[i].sticker.group.visible && this.items[i].sticker.contains(x, y, 0.1))
            {
                return this.items[i]
            }
        }
        return null
    }

    grab(item, x, y)
    {
        item.sticker.grab(x, y)
        this.trigger('grab')
    }

    drag(item, x, y, isTouch, delta)
    {
        const { sticker } = item
        if(sticker.attached)
        {
            this.trigger('peel', [sticker.pull(x, y)])
            if(!sticker.attached)
            {
                sticker.group.position.z = 16
                this.trigger('off', [item])
            }
            return
        }
        sticker.follow(x, y, isTouch, delta)
    }

    release(item)
    {
        const { sticker } = item
        if(sticker.attached)
        {
            sticker.settle()
            this.put(item) // The screen may have turned while it was held
            this.trigger('settle')
            return
        }

        const { play } = this.stage
        const { x, y } = sticker.group.position
        item.standing = false
        item.fractionX = Math.max(0.03, Math.min(0.97, (x - play.left) / (play.right - play.left)))
        item.fractionY = Math.max(0.06, Math.min(0.94, (play.top - y) / (play.top - play.bottom)))
        item.rotation = sticker.group.rotation.z * 0.5
        this.put(item, DEPTHS[item.kind])
        sticker.slap(item.rotation)
        this.trigger('stick', [item])
    }

    tap(item)
    {
        this.trigger('tap', [item])
    }

    remove(item)
    {
        const index = this.items.indexOf(item)
        if(index !== - 1)
        {
            this.items.splice(index, 1)
        }
    }

    // Take it off the list and hand the sticker over
    take(item)
    {
        this.remove(item)
        return item.sticker
    }

    clear(kind)
    {
        for(let i = this.items.length - 1; i >= 0; i--)
        {
            const item = this.items[i]
            if(item.kind === kind)
            {
                this.items.splice(i, 1)
                item.sticker.vanish(() => item.sticker.destroy())
            }
        }
    }

    /**
     * Thought bubble: the snack it is dreaming of
     */
    think(food)
    {
        if(this.thought?.food === food)
        {
            return
        }
        this.forget()
        if(food)
        {
            this.thought = { food, sticker: new Sticker(`thought-${food}`, art.thought(food), { scale: 0.72 }) }
            this.thought.sticker.group.position.z = 3
            this.thought.sticker.appear(0.72)
        }
    }

    forget()
    {
        if(this.thought)
        {
            const { sticker } = this.thought
            this.thought = null
            sticker.vanish(() => sticker.destroy())
            this.fading = sticker
        }
    }

    // Floats beside the head, on whichever side has room
    followHead(x, y, visible, delta)
    {
        if(!this.thought)
        {
            return
        }
        const { group } = this.thought.sticker
        const { play } = this.stage
        const bob = Math.sin(this.time.elapsed * 0.002) * 0.06
        const targetX = Math.min(x + 1.35, play.right - 1.05)
        const targetY = Math.min(y + 0.55, play.top - 0.9) + bob
        const blend = group.position.x === 0 && group.position.y === 0 ? 1 : 1 - Math.exp(- delta * 8)
        group.position.x += (targetX - group.position.x) * blend
        group.position.y += (targetY - group.position.y) * blend
        group.visible = visible
    }

    destroy()
    {
        this.destroyed = true
        this.friends.forEach((friend) => this.removeFriend(friend))
        for(const { sticker } of this.items)
        {
            sticker.destroy()
        }
        this.items.length = 0
        this.thought?.sticker.destroy()
        if(this.fading)
        {
            gsap.killTweensOf(this.fading.group.scale)
            this.fading.destroy()
        }
    }
}
