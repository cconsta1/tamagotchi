import Experience from '../Experience.js'

export default class Sound
{
    constructor()
    {
        this.experience = new Experience()
        this.resources = this.experience.resources

        // Setup
        this.context = null
        this.buffers = {}
        this.muted = false

        this.setUnlock()
    }

    // Browsers only allow audio after a user gesture
    setUnlock()
    {
        this.onGesture = () =>
        {
            this.unlock()
        }
        window.addEventListener('pointerdown', this.onGesture)
        window.addEventListener('keydown', this.onGesture)
    }

    unlock()
    {
        window.removeEventListener('pointerdown', this.onGesture)
        window.removeEventListener('keydown', this.onGesture)

        this.context = new AudioContext()
        this.master = this.context.createGain()
        this.master.gain.value = this.muted ? 0 : 1
        this.master.connect(this.context.destination)

        // Decode whatever is loaded now, and the rest once ready
        this.decodeAll()
        this.resources.on('ready.sound', () =>
        {
            this.decodeAll()
        })
    }

    decodeAll()
    {
        for(const source of this.resources.sources)
        {
            const bytes = this.resources.items[source.name]
            if(source.type !== 'audio' || !bytes || this.buffers[source.name])
            {
                continue
            }

            // decodeAudioData detaches the buffer, so decode a copy
            this.buffers[source.name] = 'decoding'
            this.context.decodeAudioData(bytes.slice(0))
                .then((buffer) =>
                {
                    this.buffers[source.name] = buffer
                })
                .catch((error) =>
                {
                    console.error(`Failed to decode ${source.name}`, error)
                })
        }
    }

    play(name, { volume = 1, rate = 1 } = {})
    {
        const buffer = this.buffers[name]
        if(!this.context || !(buffer instanceof AudioBuffer))
        {
            return
        }

        const source = this.context.createBufferSource()
        source.buffer = buffer
        source.playbackRate.value = rate

        const gain = this.context.createGain()
        gain.gain.value = volume

        source.connect(gain)
        gain.connect(this.master)
        source.start()
    }

    setMuted(muted)
    {
        this.muted = muted

        if(this.master)
        {
            this.master.gain.value = muted ? 0 : 1
        }
    }

    destroy()
    {
        window.removeEventListener('pointerdown', this.onGesture)
        window.removeEventListener('keydown', this.onGesture)
        this.resources.off('ready.sound')
        this.context?.close()
    }
}
