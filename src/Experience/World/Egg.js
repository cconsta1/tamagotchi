import gsap from 'gsap'
import Experience from '../Experience.js'
import EventEmitter from '../Utils/EventEmitter.js'
import { art } from '../Art/Art.js'
import Sticker from './Sticker.js'

const TAPS = 3 // Tapping works too: each tap peels a corner further

// The first sticker you ever peel. The pet is hiding underneath
export default class Egg extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.stage = this.experience.world.stage
        this.time = this.experience.time

        // Setup
        this.sticker = new Sticker('shell', art.egg(), { scale: 0.95 })
        this.taps = 0
        this.progress = { value: 0 }
        this.pulled = 0
        this.gone = false
        this.flying = false
        this.velocityX = 0
        this.velocityY = 0

        this.layout()
        this.sticker.appear(0.95)
    }

    layout()
    {
        if(!this.gone && !this.sticker.held)
        {
            this.sticker.place(0, this.stage.groundAt(0) + 1.6, 2, 0)
        }
    }

    pick(x, y)
    {
        return !this.gone && this.sticker.contains(x, y, 0.2) ? this.sticker : null
    }

    grab(sticker, x, y)
    {
        gsap.killTweensOf(this.progress)
        sticker.grab(x, y)
        this.pulled = 0
        this.trigger('grab')
    }

    drag(sticker, x, y, isTouch, delta)
    {
        if(sticker.attached)
        {
            this.pulled = sticker.pull(x, y)
            this.trigger('peel', [this.pulled])
            if(!sticker.attached)
            {
                this.gone = true
                sticker.group.position.z = 16
                this.trigger('open')
            }
            return
        }
        sticker.follow(x, y, isTouch, delta)
    }

    release(sticker, x, y, velocityX, velocityY)
    {
        if(sticker.attached)
        {
            // It is a big one: halfway is enough
            if(this.pulled > 0.5)
            {
                this.gone = true
                this.trigger('open')
                this.toss(velocityX, velocityY + 4)
                return
            }
            sticker.settle()
            this.layout() // The screen may have turned while it was held
            this.trigger('settle')
            this.showProgress()
            return
        }
        this.toss(velocityX, velocityY + 2)
    }

    tap()
    {
        this.poke()
    }

    // One more corner up. The last tap throws the shell off
    poke()
    {
        if(this.gone)
        {
            return
        }

        this.taps++
        this.trigger('crack', [this.taps / TAPS])
        if(this.taps < TAPS)
        {
            gsap.killTweensOf(this.progress)
            gsap.to(this.progress, { value: this.taps / TAPS, duration: 0.35, ease: 'back.out(2)', onUpdate: () => this.showProgress() })
            return
        }

        gsap.killTweensOf(this.progress)
        this.gone = true
        this.trigger('open')
        this.toss(5, 9)
    }

    showProgress()
    {
        const extent = this.sticker.getExtent(0.6, 0.8)
        if(this.progress.value <= 0.01)
        {
            this.sticker.flatten()
            return
        }
        this.sticker.setCurl(0.6, 0.8, extent * (1 - this.progress.value * 0.75), 0.18)
    }

    toss(velocityX, velocityY)
    {
        this.flying = true
        this.sticker.held = false
        this.velocityX = Math.max(- 14, Math.min(14, velocityX))
        this.velocityY = Math.max(- 6, Math.min(14, velocityY))
        this.sticker.group.position.z = 16
    }

    update(delta)
    {
        if(this.flying)
        {
            const { group } = this.sticker
            this.velocityY -= 18 * delta
            group.position.x += this.velocityX * delta
            group.position.y += this.velocityY * delta
            group.rotation.z -= this.velocityX * delta * 0.4
            if(group.position.y < this.stage.screen.bottom - 3)
            {
                this.flying = false
                this.trigger('done')
            }
            return
        }

        // A wiggle now and then: somebody is in there
        if(!this.gone && !this.sticker.held)
        {
            const seconds = this.time.elapsed * 0.001
            const burst = Math.max(0, Math.sin(seconds * 1.7) - 0.75) * 4
            this.sticker.group.rotation.z = Math.sin(seconds * 28) * 0.045 * burst
        }
    }

    destroy()
    {
        gsap.killTweensOf(this.progress)
        this.sticker.destroy()
    }
}
