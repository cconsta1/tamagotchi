import Experience from '../Experience.js'
import EventEmitter from './EventEmitter.js'

// Versioned localStorage save. Triggers 'save' when the page is about to go away
export default class Storage extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.config = this.experience.config.storage

        this.setPageEvents()
    }

    // Ask listeners to save when the tab hides or the page unloads
    setPageEvents()
    {
        this.onVisibilityChange = () =>
        {
            if(document.visibilityState === 'hidden')
            {
                this.trigger('save')
            }
        }
        this.onPageHide = () =>
        {
            this.trigger('save')
        }

        document.addEventListener('visibilitychange', this.onVisibilityChange)
        window.addEventListener('pagehide', this.onPageHide)
    }

    load()
    {
        try
        {
            const raw = window.localStorage.getItem(this.config.key)
            if(!raw)
            {
                return null
            }

            // Saves from another version are dropped, not migrated
            const data = JSON.parse(raw)
            return data.version === this.config.version ? data : null
        }
        catch
        {
            return null
        }
    }

    save(data)
    {
        try
        {
            window.localStorage.setItem(this.config.key, JSON.stringify({ ...data, version: this.config.version }))
            return true
        }
        catch
        {
            // Private mode or full storage: the game still runs, it just forgets
            return false
        }
    }

    clear()
    {
        try
        {
            window.localStorage.removeItem(this.config.key)
        }
        catch
        {
            // Nothing to clear
        }
    }

    destroy()
    {
        document.removeEventListener('visibilitychange', this.onVisibilityChange)
        window.removeEventListener('pagehide', this.onPageHide)
    }
}
