import EventEmitter from './EventEmitter.js'

export default class Time extends EventEmitter
{
    constructor()
    {
        super()

        // Setup
        this.start = Date.now()
        this.current = this.start
        this.elapsed = 0
        this.delta = 16
        this.maxDelta = 100
        this.hidden = document.hidden

        this.setVisibility()

        // One callback for every frame, not a new closure each time
        this.onFrame = () =>
        {
            this.tick()
        }
        this.frame = window.requestAnimationFrame(this.onFrame)
    }

    // Pause the simulation while the tab is hidden
    setVisibility()
    {
        this.onVisibilityChange = () =>
        {
            this.hidden = document.hidden

            // Skip the gap so the first visible frame is a normal one
            this.current = Date.now()
            this.trigger(this.hidden ? 'hide' : 'show')
        }
        document.addEventListener('visibilitychange', this.onVisibilityChange)
    }

    tick()
    {
        const currentTime = Date.now()
        this.delta = Math.min(currentTime - this.current, this.maxDelta)
        this.current = currentTime
        this.elapsed = this.current - this.start

        this.trigger('tick')

        this.frame = window.requestAnimationFrame(this.onFrame)
    }

    destroy()
    {
        window.cancelAnimationFrame(this.frame)
        document.removeEventListener('visibilitychange', this.onVisibilityChange)
    }
}
