import Experience from '../Experience.js'
import EventEmitter from '../Utils/EventEmitter.js'
import Stage from './Stage.js'
import Sheet from './Sheet.js'
import Words from './Words.js'
import RobotKit from './Robot/RobotKit.js'
import Portraits from './Robot/Portraits.js'
import Pet from './Pet/Pet.js'
import Friends from './Pet/Friends.js'
import Clouds from './Items/Clouds.js'
import Mess from './Items/Mess.js'
import Props from './Items/Props.js'
import Particles from './Effects/Particles.js'
import Game from './Game.js'

export default class World extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.resources = this.experience.resources
        this.time = this.experience.time

        this.isReady = false

        // Wait for the stickers to be printed
        this.resources.on('ready.world', () =>
        {
            this.stage = new Stage() // First: everything else asks it where things go
            this.particles = new Particles()
            this.words = new Words()
            this.robots = new RobotKit()
            this.portraits = new Portraits()
            this.pet = new Pet()
            this.friends = new Friends()
            this.clouds = new Clouds()
            this.mess = new Mess()
            this.props = new Props()
            this.sheet = new Sheet()
            this.game = new Game()

            this.isReady = true
            this.trigger('ready')
        })
    }

    resize()
    {
        if(!this.isReady)
        {
            return
        }

        this.stage.applyLayout(this.experience.ui.layout)
        this.sheet.layout()
        this.pet.layout()
        this.friends.layout()
        this.clouds.layout()
        this.mess.layout()
        this.props.layout()
        this.game.layout()
    }

    update()
    {
        // Everything waits while the tab is hidden
        if(!this.isReady || this.time.hidden)
        {
            return
        }

        const delta = this.time.delta * 0.001

        this.stage.update()
        this.game.update(delta)
        this.sheet.update(delta)
        this.words.update(delta)
        this.mess.update(delta)
        this.pet.update(delta)
        this.friends.update(delta)
        this.clouds.update(delta)
        this.particles.update(delta)
    }

    destroy()
    {
        this.resources.off('ready.world')
        if(this.isReady)
        {
            this.game.destroy()
            this.sheet.destroy()
            this.props.destroy()
            this.mess.destroy()
            this.clouds.destroy()
            this.friends.destroy()
            this.pet.destroy()
            this.portraits.destroy()
            this.robots.destroy()
            this.words.destroy()
            this.particles.destroy()
            this.stage.destroy()
        }
    }
}
