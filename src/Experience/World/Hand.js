import Experience from '../Experience.js'

// What the finger is holding. Owners (the sheet, the words, the pet...) say what is under
// a point and react to grab, drag, release and tap, so every sticker answers the same way
export default class Hand
{
    constructor(owners)
    {
        this.experience = new Experience()
        this.pointer = this.experience.pointer
        this.stage = this.experience.world.stage

        // Setup
        this.owners = owners // Topmost first
        this.owner = null
        this.item = null
        this.x = 0
        this.y = 0
        this.cursor = ''
        this.onCursor = null
        this.looking = false // Dragging on nothing moves the view

        this.setPointer()
    }

    setPointer()
    {
        this.pointer.on('down.hand', () =>
        {
            this.locate()
            const owner = this.find()
            this.looking = !owner
            if(!owner)
            {
                return
            }

            this.owner = owner
            this.item = owner.pick(this.x, this.y)
            owner.grab?.(this.item, this.x, this.y)
            this.setCursor('grabbing')
        })

        this.pointer.on('move.hand', () =>
        {
            if(!this.pointer.isDown)
            {
                this.locate()
                this.setCursor(this.pointer.isInside && this.find() ? 'grab' : '')
            }
        })

        this.pointer.on('up.hand', (isTap) =>
        {
            this.looking = false
            if(!this.owner)
            {
                return
            }

            this.locate()
            const { owner, item } = this
            this.drop()
            const { unit } = this.stage
            owner.release?.(item, this.x, this.y, this.pointer.velocity.x * unit, - this.pointer.velocity.y * unit, isTap)
            if(isTap)
            {
                owner.tap?.(item, this.x, this.y)
            }
        })
    }

    locate()
    {
        this.x = this.stage.toX(this.pointer.screen.x)
        this.y = this.stage.toY(this.pointer.screen.y)
    }

    find()
    {
        for(let i = 0; i < this.owners.length; i++)
        {
            if(this.owners[i].pick(this.x, this.y))
            {
                return this.owners[i]
            }
        }
        return null
    }

    setCursor(cursor)
    {
        if(cursor !== this.cursor)
        {
            this.cursor = cursor
            this.onCursor?.(cursor)
        }
    }

    // Let go without telling the owner, when the thing in hand is taken away
    drop()
    {
        this.owner = null
        this.item = null
        this.setCursor('')
    }

    isHolding(owner)
    {
        return this.owner === owner
    }

    update(delta)
    {
        if(this.looking)
        {
            const { velocity } = this.pointer
            this.experience.camera.look(- velocity.x * this.stage.unit * delta, velocity.y * this.stage.unit * delta)
        }
        if(this.owner && this.pointer.hasMoved)
        {
            this.locate()
            this.owner.drag?.(this.item, this.x, this.y, this.pointer.isTouch, delta)
        }
    }

    destroy()
    {
        this.pointer.off('down.hand')
        this.pointer.off('move.hand')
        this.pointer.off('up.hand')
        this.onCursor = null
    }
}
