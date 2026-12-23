import Experience from '../../Experience.js'
import EventEmitter from '../../Utils/EventEmitter.js'
import { art } from '../../Art/Art.js'
import Sticker from '../Sticker.js'

// What goes in must come out. Peel them off the grass and fling them away
export default class Mess extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.stage = this.experience.world.stage
        this.config = this.experience.config.mess

        // Setup
        this.items = []
        this.queue = [] // Seconds until each meal comes out
    }

    queueDigest()
    {
        this.queue.push(this.config.digestDelay)
    }

    // Stuck to the grass where the pet stood
    drop(x)
    {
        if(this.count() >= this.config.max)
        {
            return false
        }

        const range = this.stage.getWalkRange() + 0.6
        const ratio = Math.max(- 1, Math.min(1, x / range))
        const item = { sticker: new Sticker('poop', art.item('poop'), { scale: 0.62 }), ratio, state: 'stuck', velocityX: 0, velocityY: 0 }
        this.items.push(item)
        this.put(item)
        item.sticker.appear(0.62)
        this.trigger('drop', [item.sticker.group.position.x, item.sticker.group.position.y])
        this.trigger('change', [this.count()])
        return true
    }

    put(item)
    {
        const x = item.ratio * (this.stage.getWalkRange() + 0.6)
        item.sticker.place(x, this.stage.groundAt(x) - 0.15, 1.2, item.ratio * - 0.12)
    }

    layout()
    {
        for(const item of this.items)
        {
            if(item.state === 'stuck')
            {
                this.put(item)
            }
        }
    }

    count()
    {
        let total = 0
        for(let i = 0; i < this.items.length; i++)
        {
            total += this.items[i].state === 'stuck' ? 1 : 0
        }
        return total
    }

    pick(x, y)
    {
        for(let i = this.items.length - 1; i >= 0; i--)
        {
            const item = this.items[i]
            if(item.state === 'stuck' && item.sticker.contains(x, y, 0.16))
            {
                return item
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
                item.state = 'held'
                sticker.group.position.z = 16
                this.trigger('off', [sticker.group.position.x, sticker.group.position.y])
                this.trigger('change', [this.count()])
            }
            return
        }
        sticker.follow(x, y, isTouch, delta)
    }

    release(item, x, y, velocityX, velocityY)
    {
        if(item.sticker.attached)
        {
            item.sticker.settle()
            this.put(item) // The screen may have turned while it was held
            this.trigger('settle')
            return
        }
        this.fling(item, velocityX, velocityY + 3)
    }

    tap(item)
    {
        this.trigger('off', [item.sticker.group.position.x, item.sticker.group.position.y])
        this.fling(item, (Math.random() - 0.5) * 8, 10)
        this.trigger('change', [this.count()])
    }

    fling(item, velocityX, velocityY)
    {
        item.state = 'flying'
        item.sticker.held = false
        item.velocityX = Math.max(- 14, Math.min(14, velocityX))
        item.velocityY = Math.max(- 4, Math.min(14, velocityY))
        item.sticker.group.position.z = 16
        item.sticker.setCurl(0, - 1, item.sticker.getExtent(0, 1) * 0.35, 0.3)
    }

    update(delta)
    {
        for(let i = this.items.length - 1; i >= 0; i--)
        {
            const item = this.items[i]
            if(item.state !== 'flying')
            {
                continue
            }

            const { group } = item.sticker
            item.velocityY -= 20 * delta
            group.position.x += item.velocityX * delta
            group.position.y += item.velocityY * delta
            group.rotation.z += item.velocityX * delta * - 0.7
            if(group.position.y < this.stage.screen.bottom - 1.5)
            {
                item.sticker.destroy()
                this.items.splice(i, 1)
            }
        }
    }

    // Meals work their way through on simulation time
    digest(delta, x)
    {
        for(let i = this.queue.length - 1; i >= 0; i--)
        {
            this.queue[i] -= delta
            if(this.queue[i] <= 0)
            {
                this.queue.splice(i, 1)
                this.drop(x)
            }
        }
    }

    clear()
    {
        for(const item of this.items)
        {
            item.sticker.destroy()
        }
        this.items.length = 0
        this.queue.length = 0
        this.trigger('change', [0])
    }

    destroy()
    {
        for(const item of this.items)
        {
            item.sticker.destroy()
        }
        this.items.length = 0
    }
}
