import Experience from '../Experience.js'

// Web Audio: every effect is synthesized from oscillators and envelopes,
// and an audio file with the same name in sources.js replaces the synth when present
export default class Sound
{
    constructor()
    {
        this.experience = new Experience()
        this.resources = this.experience.resources
        this.config = this.experience.config.sound

        // Setup
        this.context = null
        this.buffers = {}
        this.muted = false
        this.volume = this.config.volume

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

        // A hard limiter after the master, so stacked square waves never clip
        const { threshold, ratio, release } = this.config.limiter
        this.limiter = this.context.createDynamicsCompressor()
        this.limiter.threshold.value = threshold
        this.limiter.knee.value = 0
        this.limiter.ratio.value = ratio
        this.limiter.attack.value = 0.002
        this.limiter.release.value = release
        this.master.connect(this.limiter)
        this.limiter.connect(this.context.destination)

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
    // A chiptune note: square or triangle, a click-free attack, a flat hold, a short release
    note({ type = 'square', frequency, slide = frequency, start = 0, duration = 0.08, volume = 0.08, output })
    {
        const time = this.context.currentTime + start
        const oscillator = this.context.createOscillator()
        const gain = this.context.createGain()

        oscillator.type = type
        oscillator.frequency.setValueAtTime(frequency, time)
        if(slide !== frequency)
        {
            oscillator.frequency.exponentialRampToValueAtTime(slide, time + duration)
        }

        const release = Math.min(0.04, duration * 0.4)
        gain.gain.setValueAtTime(0, time)
        gain.gain.linearRampToValueAtTime(volume, time + 0.004)
        gain.gain.setValueAtTime(volume, time + duration - release)
        gain.gain.linearRampToValueAtTime(0, time + duration)

        oscillator.connect(gain)
        gain.connect(output)
        oscillator.start(time)
        oscillator.stop(time + duration + 0.01)
    }

    // Notes in a row, step seconds apart; the last one can ring longer
    melody({ type = 'square', notes, step = 0.08, start = 0, duration = step * 0.85, last = duration, volume = 0.08, pitch = 1, output })
    {
        for(let i = 0; i < notes.length; i++)
        {
            this.note({
                type,
                frequency: notes[i] * pitch,
                start: start + i * step,
                duration: i === notes.length - 1 ? last : duration,
                volume,
                output
            })
        }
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
    // Chiptune palette: square for blips and jingles, triangle for soft and low parts,
    // noise only for puffs and wipes. Note names in Hz: C5 523, E5 659, G5 784, C6 1047
    setSynths()
    {
        this.synths = {
            // HUD keys: A moves the cursor, B confirms, C backs out
            cursor: (output, pitch) =>
            {
                this.note({ frequency: 1568 * pitch, duration: 0.03, volume: 0.06, output })
            },
            confirm: (output, pitch) =>
            {
                this.melody({ notes: [1047, 1568], step: 0.045, last: 0.07, volume: 0.07, pitch, output })
            },
            back: (output, pitch) =>
            {
                this.melody({ notes: [784, 523], step: 0.045, last: 0.07, volume: 0.07, pitch, output })
            },
            pop: (output, pitch) =>
            {
                this.note({ frequency: 440 * pitch, slide: 1100 * pitch, duration: 0.07, volume: 0.08, output })
            },
            chirp: (output, pitch) =>
            {
                this.note({ type: 'triangle', frequency: 1100 * pitch, slide: 1750 * pitch, duration: 0.07, volume: 0.22, output })
                this.note({ type: 'triangle', frequency: 1400 * pitch, slide: 2300 * pitch, start: 0.08, duration: 0.09, volume: 0.22, output })
            },
            // Munch, munch, gulp
            eat: (output, pitch) =>
            {
                this.note({ frequency: 392 * pitch, slide: 330 * pitch, duration: 0.06, volume: 0.07, output })
                this.note({ frequency: 392 * pitch, slide: 330 * pitch, start: 0.11, duration: 0.06, volume: 0.07, output })
                this.note({ type: 'triangle', frequency: 660 * pitch, slide: 990 * pitch, start: 0.22, duration: 0.1, volume: 0.2, output })
            },
            // A noise swipe with a rising square sparkle on top
            wipe: (output, pitch) =>
            {
                this.hiss({ from: 1400 * pitch, to: 6000 * pitch, duration: 0.18, volume: 0.16, output })
                this.melody({ notes: [1319, 1568, 2093], step: 0.04, start: 0.06, volume: 0.04, pitch, output })
            },
            plip: (output, pitch) =>
            {
                this.note({ type: 'triangle', frequency: 900 * pitch, slide: 260 * pitch, duration: 0.1, volume: 0.25, output })
                this.note({ type: 'triangle', frequency: 520 * pitch, slide: 380 * pitch, start: 0.11, duration: 0.07, volume: 0.14, output })
            },
            coin: (output, pitch) =>
            {
                this.note({ frequency: 988 * pitch, duration: 0.07, volume: 0.07, output })
                this.note({ frequency: 1319 * pitch, start: 0.07, duration: 0.2, volume: 0.07, output })
            },
            // Two falling steps, soft
            sad: (output, pitch) =>
            {
                this.note({ type: 'triangle', frequency: 494 * pitch, slide: 466 * pitch, duration: 0.22, volume: 0.22, output })
                this.note({ type: 'triangle', frequency: 392 * pitch, slide: 349 * pitch, start: 0.26, duration: 0.4, volume: 0.22, output })
            },
            annoyed: (output, pitch) =>
            {
                this.note({ frequency: 180 * pitch, slide: 150 * pitch, duration: 0.1, volume: 0.06, output })
                this.note({ frequency: 180 * pitch, slide: 120 * pitch, start: 0.14, duration: 0.16, volume: 0.06, output })
            },
            levelUp: (output, pitch) =>
            {
                this.melody({ notes: [523, 659, 784, 1047, 784, 1047], step: 0.07, last: 0.3, volume: 0.07, pitch, output })
                this.melody({ type: 'triangle', notes: [262, 392, 523], step: 0.14, last: 0.3, volume: 0.18, pitch, output })
            },
            // The classic attention call: three short beeps, then quiet
            lowAlert: (output, pitch) =>
            {
                this.melody({ notes: [1568, 1568, 1568], step: 0.14, duration: 0.07, volume: 0.06, pitch, output })
            },
            // Slow descending minor line over a low triangle, ending on a long low note
            death: (output, pitch) =>
            {
                this.melody({ notes: [784, 740, 698, 659, 523], step: 0.2, duration: 0.17, last: 0.6, volume: 0.06, pitch, output })
                this.note({ type: 'triangle', frequency: 131 * pitch, slide: 98 * pitch, start: 0.8, duration: 0.7, volume: 0.22, output })
            },
            shake: (output, pitch) =>
            {
                this.note({ type: 'triangle', frequency: 160 * pitch, slide: 70 * pitch, duration: 0.14, volume: 0.35, output })
                this.hiss({ from: 900 * pitch, to: 400 * pitch, duration: 0.1, volume: 0.1, output })
            },
            // Pop at once, then a short fanfare timed to land with the robot's reveal
            hatch: (output, pitch) =>
            {
                const reveal = this.experience.config.hatch.revealDelay
                this.hiss({ from: 500 * pitch, to: 5000 * pitch, duration: 0.3, volume: 0.25, q: 0.8, output })
                this.note({ frequency: 262 * pitch, slide: 1047 * pitch, duration: 0.2, volume: 0.06, output })
                this.melody({ notes: [784, 1047, 1319, 1568], step: 0.07, start: reveal, last: 0.32, volume: 0.07, pitch, output })
                this.melody({ type: 'triangle', notes: [262, 392], step: 0.14, start: reveal, last: 0.32, volume: 0.2, pitch, output })
            },
            whoosh: (output, pitch) =>
            {
                this.hiss({ from: 300 * pitch, to: 1800 * pitch, duration: 0.35, volume: 0.16, q: 0.7, output })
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
