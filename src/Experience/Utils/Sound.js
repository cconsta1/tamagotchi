import Experience from '../Experience.js'

// Web Audio: every effect is synthesized from oscillators and envelopes,
// and an audio file with the same name in sources.js replaces the synth when present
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
        this.volume = 0.8

        this.setSynths()
        this.setUnlock()
        this.setDebug()
    }

    // Audition every effect
    setDebug()
    {
        const debug = this.experience.debug
        if(!debug.active)
        {
            return
        }

        this.debugFolder = debug.ui.addFolder('Sound')
        this.debugFolder.add(this, 'volume').min(0).max(1).step(0.01).onChange(() =>
        {
            this.setMuted(this.muted)
        })
        for(const name in this.synths)
        {
            this.debugFolder.add({ [name]: () => this.play(name) }, name)
        }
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
        this.master.gain.value = this.muted ? 0 : this.volume
        this.master.connect(this.context.destination)

        // One second of white noise, shared by the noisy effects
        const length = this.context.sampleRate
        this.noise = this.context.createBuffer(1, length, this.context.sampleRate)
        const data = this.noise.getChannelData(0)
        for(let i = 0; i < length; i++)
        {
            data[i] = Math.random() * 2 - 1
        }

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

    /**
     * Building blocks
     */
    // A tone that glides between frequencies with a quick attack and decay
    tone({ type = 'sine', from, to = from, start = 0, duration = 0.15, volume = 0.3, output })
    {
        const time = this.context.currentTime + start
        const oscillator = this.context.createOscillator()
        const gain = this.context.createGain()

        oscillator.type = type
        oscillator.frequency.setValueAtTime(from, time)
        oscillator.frequency.exponentialRampToValueAtTime(to, time + duration)

        gain.gain.setValueAtTime(0.0001, time)
        gain.gain.exponentialRampToValueAtTime(volume, time + 0.01)
        gain.gain.exponentialRampToValueAtTime(0.0001, time + duration)

        oscillator.connect(gain)
        gain.connect(output)
        oscillator.start(time)
        oscillator.stop(time + duration + 0.02)
    }

    // Filtered noise, for swooshes and puffs
    hiss({ from, to = from, start = 0, duration = 0.2, volume = 0.3, q = 1.5, output })
    {
        const time = this.context.currentTime + start
        const source = this.context.createBufferSource()
        const filter = this.context.createBiquadFilter()
        const gain = this.context.createGain()

        source.buffer = this.noise
        filter.type = 'bandpass'
        filter.Q.value = q
        filter.frequency.setValueAtTime(from, time)
        filter.frequency.exponentialRampToValueAtTime(to, time + duration)

        gain.gain.setValueAtTime(0.0001, time)
        gain.gain.exponentialRampToValueAtTime(volume, time + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.0001, time + duration)

        source.connect(filter)
        filter.connect(gain)
        gain.connect(output)
        source.start(time)
        source.stop(time + duration + 0.02)
    }

    // The effects, each takes an output node and a pitch multiplier
    setSynths()
    {
        this.synths = {
            pop: (output, pitch) =>
            {
                this.tone({ from: 420 * pitch, to: 1100 * pitch, duration: 0.09, volume: 0.4, output })
            },
            chirp: (output, pitch) =>
            {
                this.tone({ type: 'triangle', from: 1100 * pitch, to: 1750 * pitch, duration: 0.07, volume: 0.25, output })
                this.tone({ type: 'triangle', from: 1400 * pitch, to: 2300 * pitch, start: 0.08, duration: 0.09, volume: 0.25, output })
            },
            eat: (output, pitch) =>
            {
                const notes = [520, 430, 560]
                notes.forEach((note, i) =>
                {
                    this.tone({ type: 'square', from: note * pitch, to: note * 0.8 * pitch, start: i * 0.09, duration: 0.07, volume: 0.09, output })
                })
            },
            wipe: (output, pitch) =>
            {
                this.hiss({ from: 1400 * pitch, to: 6000 * pitch, duration: 0.22, volume: 0.25, output })
            },
            plip: (output, pitch) =>
            {
                this.tone({ from: 900 * pitch, to: 260 * pitch, duration: 0.1, volume: 0.3, output })
                this.tone({ type: 'triangle', from: 520 * pitch, to: 380 * pitch, start: 0.11, duration: 0.07, volume: 0.15, output })
            },
            coin: (output, pitch) =>
            {
                this.tone({ type: 'square', from: 988 * pitch, duration: 0.07, volume: 0.1, output })
                this.tone({ type: 'square', from: 1319 * pitch, start: 0.07, duration: 0.22, volume: 0.1, output })
            },
            sad: (output, pitch) =>
            {
                this.tone({ type: 'triangle', from: 520 * pitch, to: 260 * pitch, duration: 0.5, volume: 0.25, output })
                this.tone({ type: 'triangle', from: 390 * pitch, to: 196 * pitch, start: 0.45, duration: 0.6, volume: 0.2, output })
            },
            annoyed: (output, pitch) =>
            {
                this.tone({ type: 'sawtooth', from: 180 * pitch, to: 150 * pitch, duration: 0.12, volume: 0.12, output })
                this.tone({ type: 'sawtooth', from: 180 * pitch, to: 120 * pitch, start: 0.15, duration: 0.18, volume: 0.12, output })
            },
            levelUp: (output, pitch) =>
            {
                const notes = [523, 659, 784, 1047]
                notes.forEach((note, i) =>
                {
                    this.tone({ type: 'triangle', from: note * pitch, start: i * 0.09, duration: i === 3 ? 0.45 : 0.12, volume: 0.25, output })
                })
            },
            shake: (output, pitch) =>
            {
                this.tone({ from: 160 * pitch, to: 70 * pitch, duration: 0.14, volume: 0.45, output })
                this.hiss({ from: 900 * pitch, to: 400 * pitch, duration: 0.1, volume: 0.12, output })
            },
            hatch: (output, pitch) =>
            {
                this.hiss({ from: 500 * pitch, to: 5000 * pitch, duration: 0.45, volume: 0.35, q: 0.8, output })
                this.tone({ from: 300 * pitch, to: 1400 * pitch, duration: 0.35, volume: 0.3, output })
                this.synths.levelUp(output, pitch * 1.2)
            },
            whoosh: (output, pitch) =>
            {
                this.hiss({ from: 300 * pitch, to: 1800 * pitch, duration: 0.35, volume: 0.2, q: 0.7, output })
            }
        }
    }

    /**
     * Play
     */
    // A file with this name wins, otherwise the synth
    play(name, { volume = 1, pitch = 1 } = {})
    {
        if(!this.context || this.muted)
        {
            return
        }

        const output = this.context.createGain()
        output.gain.value = volume
        output.connect(this.master)

        const buffer = this.buffers[name]
        if(buffer instanceof AudioBuffer)
        {
            const source = this.context.createBufferSource()
            source.buffer = buffer
            source.playbackRate.value = pitch
            source.connect(output)
            source.start()
        }
        else if(this.synths[name])
        {
            this.synths[name](output, pitch)
        }
    }

    setMuted(muted)
    {
        this.muted = muted

        if(this.master)
        {
            this.master.gain.value = muted ? 0 : this.volume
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
