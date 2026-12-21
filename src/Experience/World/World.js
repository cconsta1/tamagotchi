import Experience from '../Experience.js'
import EventEmitter from '../Utils/EventEmitter.js'
import Environment from './Environment.js'
import Outline from './Outline.js'
import Island from './Island.js'
import Egg from './Egg.js'
import Pet from './Pet/Pet.js'
import Mess from './Items/Mess.js'
import Food from './Items/Food.js'
import Particles from './Effects/Particles.js'
import Game from './Game.js'

export default class World extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.scene = this.experience.scene
        this.resources = this.experience.resources
        this.time = this.experience.time

        this.isReady = false

        // Wait for resources
        this.resources.on('ready', () =>
        {
            // Setup
            this.environment = new Environment()
            this.outline = new Outline()
            this.island = new Island()
            this.particles = new Particles()
            this.pet = new Pet() // Before the egg, which is sized from the robot
            this.egg = new Egg()
            this.mess = new Mess()
            this.food = new Food()
            this.game = new Game()

            this.isReady = true
            this.trigger('ready')
        })
    }

    resize()
    {
        if(this.isReady)
        {
            this.particles.resize()
        }
    }

    update()
    {
        if(!this.isReady)
        {
            return
        }

        // Seconds, like the animation mixers expect
        const delta = this.time.delta * 0.001

        this.game.update(delta)
        this.egg.update()
        this.pet.update(delta)
        this.food.update(delta)
        this.mess.update(delta)
        this.particles.update(delta)
    }

    destroy()
    {
        if(this.isReady)
        {
            this.game.destroy()
        }
    }
}
