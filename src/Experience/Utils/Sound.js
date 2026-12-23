import Experience from '../Experience.js'

// First two resonances of each vowel, in Hz, already shrunk to a small creature's mouth
const VOWELS = { a: [980, 1650], i: [360, 3000], u: [400, 1200], e: [600, 2500], o: [560, 1050], n: [300, 1100] }

// Sound words, spoken: consonant, vowel, length. Pitch is relative to the pet's voice
const SPEECH = {
    slap: { pitch: 1.1, bend: - 0.12, syllables: [['s', 'a', 0.16], ['p', '', 0.05]] },
    peel: { pitch: 1.1, bend: 0.35, syllables: [['p', 'i', 0.22], ['', 'u', 0.07]] },
    grr: { pitch: 0.42, bend: - 0.3, growl: 24, syllables: [['g', 'u', 0.2], ['r', 'u', 0.5]] },
    nom: { pitch: 0.95, bend: 0.05, syllables: [['', 'o', 0.11], ['', 'n', 0.12]] },
    boing: { pitch: 0.8, bend: 0.75, syllables: [['b', 'o', 0.1], ['', 'i', 0.1], ['', 'n', 0.16]] },
    scrub: { pitch: 0.95, bend: 0.1, syllables: [['s', 'u', 0.08], ['k', 'a', 0.12], ['b', '', 0.04]] },
    zzz: { pitch: 0.7, bend: - 0.2, soft: true, syllables: [['s', 'u', 0.3], ['', 'i', 0.36]] },
    wow: { pitch: 1.25, bend: 0.25, syllables: [['', 'u', 0.06], ['', 'a', 0.18], ['', 'u', 0.12]] },
    boom: { pitch: 0.62, bend: - 0.3, thump: true, syllables: [['b', 'u', 0.2], ['', 'n', 0.16]] },
    toot: { pitch: 0.55, bend: 0.2, growl: 40, syllables: [['t', 'u', 0.34], ['t', '', 0.04]] },
    rawr: { pitch: 0.7, bend: - 0.15, growl: 32, syllables: [['r', 'a', 0.2], ['', 'o', 0.26]] },
    ah: { pitch: 1.25, bend: 0.3, syllables: [['', 'a', 0.12]] },
    hee: { pitch: 1.4, bend: - 0.1, syllables: [['', 'i', 0.07], ['', 'i', 0.07], ['', 'i', 0.09]] },
    huh: { pitch: 1.05, bend: 0.5, syllables: [['', 'u', 0.14]] }
}

// Little loops, in semitones from the root, one step per eighth note. null rests
const _ = null
const TUNES = {
    day:
    {
        tempo: 112,
        root: 523.25,
        lead: [0, _, 4, 7, _, 4, 9, _, 7, _, 4, _, 2, 4, _, _, 0, _, 4, 7, _, 12, 9, _, 7, 4, 2, _, 0, _, _, _],
        bass: [0, _, 7, _, 0, _, 7, _, 5, _, 9, _, 5, _, 7, _, 0, _, 7, _, 9, _, 4, _, 5, _, 7, _, 0, _, 0, _],
        beat: 'x.o.x.oox.o.x.o.',
        lull: false
    },
    night:
    {
        tempo: 66,
        root: 523.25,
        lead: [7, _, 4, _, 0, _, _, _, 9, _, 7, _, 4, _, _, _, 7, _, 4, _, 2, _, 4, _, 0, _, _, _, _, _, _, _],
        bass: [0, _, _, _, 4, _, _, _, 5, _, _, _, 0, _, _, _, 0, _, _, _, 7, _, _, _, 0, _, _, _, _, _, _, _],
        beat: '',
        lull: true
    },
    storm:
    {
        tempo: 156,
        root: 440,
        lead: [0, 0, 3, _, 5, _, 3, _, 7, _, 5, 3, 0, _, _, _, 0, 0, 3, _, 5, _, 7, _, 10, _, 7, 5, 3, _, 2, _],
        bass: [0, _, 0, 0, _, 0, 0, _, 8, _, 8, 8, _, 8, 7, _, 0, _, 0, 0, _, 0, 0, _, 5, _, 5, 5, 7, _, 7, _],
        beat: 'x.oxx.o.x.oxx.oo',
        lull: false
    }
}

// Web Audio, all synthesized: a small mouth that says the sound words, sticky tape,
// slaps, and a toy band. A file with a matching name in sources.js replaces an effect
export default class Sound
{
    constructor()
    {
        this.experience = new Experience()
        this.resources = this.experience.resources
        this.time = this.experience.time
        this.config = this.experience.config.sound

        // Setup
        this.context = null
        this.buffers = {}
        this.muted = false
        this.volume = this.config.volume
        this.voice = this.config.voice.baby
        this.tune = null
        this.step = 0
        this.nextStep = 0
        this.peelLevel = 0

        this.setEffects()
        this.setUnlock()
        this.setVisibility()
        this.setDebug()
    }

    // Audition everything
    setDebug()
    {
        const debug = this.experience.debug
        if(!debug.active)
        {
            return
        }

        this.debugFolder = debug.ui.addFolder('Sound').close()
        this.debugFolder.add(this, 'volume').min(0).max(1).step(0.01).onChange(() => this.setMuted(this.muted))
        for(const name in this.effects)
        {
            this.debugFolder.add({ [name]: () => this.play(name) }, name)
        }
        for(const name in SPEECH)
        {
            this.debugFolder.add({ [name]: () => this.speak(name) }, name)
        }
    }

    /**
     * Context
     */
    // Browsers want a gesture first. On iOS only a click counts, never a drag, and a phone
    // call can cut the audio off, so keep listening and wake it whenever it is not running
    setUnlock()
    {
        this.canvas = this.experience.canvas
        this.onGesture = () =>
        {
            if(!this.context)
            {
                // Made too early it would stay silent and save every sound up for later
                if(!this.isAllowed())
                {
                    return
                }
                this.createContext()
            }
            if(this.context.state !== 'running')
            {
                this.context.resume().catch(() => {})
            }
        }
        window.addEventListener('pointerdown', this.onGesture, true)
        window.addEventListener('pointerup', this.onGesture, true)
        window.addEventListener('click', this.onGesture, true)
        window.addEventListener('keydown', this.onGesture, true)

        // iOS sends no click for a tap on the canvas unless the canvas itself listens for one
        this.canvas.addEventListener('click', this.onGesture)
    }

    isAllowed()
    {
        return navigator.userActivation?.isActive ?? true
    }

    // iPhones silence web pages in Silent Mode unless the page says it is playing media.
    // That also pauses other music, so give it back when the game is muted
    setSession()
    {
        if(navigator.audioSession)
        {
            navigator.audioSession.type = this.muted ? 'ambient' : 'playback'
        }
    }

    setVisibility()
    {
        this.time.on('hide.sound', () =>
        {
            this.context?.suspend().catch(() => {})
        })
        this.time.on('show.sound', () =>
        {
            this.context?.resume().catch(() => {})
        })
    }

    createContext()
    {
        this.setSession()
        this.context = new AudioContext()
        this.master = this.context.createGain()
        this.master.gain.value = this.muted ? 0 : this.volume

        const { threshold, ratio, release } = this.config.limiter
        this.limiter = this.context.createDynamicsCompressor()
        this.limiter.threshold.value = threshold
        this.limiter.knee.value = 4
        this.limiter.ratio.value = ratio
        this.limiter.attack.value = 0.002
        this.limiter.release.value = release
        this.master.connect(this.limiter)
        this.limiter.connect(this.context.destination)

        this.band = this.context.createGain()
        this.band.gain.value = this.config.music
        this.band.connect(this.master)

        // One second of noise for breath, and one of sparse crackle for sticky tape
        const length = this.context.sampleRate
        this.noise = this.context.createBuffer(1, length, length)
        this.crackle = this.context.createBuffer(1, length, length)
        const noise = this.noise.getChannelData(0)
        const crackle = this.crackle.getChannelData(0)
        let spark = 0
        for(let i = 0; i < length; i++)
        {
            noise[i] = Math.random() * 2 - 1
            spark = Math.random() < 0.012 ? 1 : spark * 0.9
            crackle[i] = noise[i] * (0.12 + spark)
        }

        this.setPeel()
        this.decodeAll()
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

    isReady()
    {
        return this.context && !this.muted && (this.context.state === 'running' || this.isAllowed())
    }

    /**
     * Building blocks
     */
    note({ type = 'triangle', frequency, slide = frequency, time = this.context.currentTime, duration = 0.1, volume = 0.2, output })
    {
        const oscillator = this.context.createOscillator()
        const gain = this.context.createGain()
        oscillator.type = type
        oscillator.frequency.setValueAtTime(frequency, time)
        oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, slide), time + duration)
        gain.gain.setValueAtTime(0, time)
        gain.gain.linearRampToValueAtTime(volume, time + 0.004)
        gain.gain.exponentialRampToValueAtTime(0.0008, time + duration)
        oscillator.connect(gain)
        gain.connect(output)
        oscillator.start(time)
        oscillator.stop(time + duration + 0.02)
    }

    hiss({ type = 'bandpass', from, to = from, time = this.context.currentTime, duration = 0.1, volume = 0.3, q = 1, output })
    {
        const source = this.context.createBufferSource()
        const filter = this.context.createBiquadFilter()
        const gain = this.context.createGain()
        source.buffer = this.noise
        filter.type = type
        filter.Q.value = q
        filter.frequency.setValueAtTime(from, time)
        filter.frequency.exponentialRampToValueAtTime(to, time + duration)
        gain.gain.setValueAtTime(volume, time)
        gain.gain.exponentialRampToValueAtTime(0.0008, time + duration)
        source.connect(filter)
        filter.connect(gain)
        gain.connect(output)
        source.start(time, Math.random() * 0.5)
        source.stop(time + duration + 0.02)
    }

    createOutput(volume)
    {
        const output = this.context.createGain()
        output.gain.value = volume
        output.connect(this.master)
        return output
    }

    /**
     * Effects
     */
    setEffects()
    {
        this.effects = {
            // A palm on paper: crack, then the thud of the table under it
            slap: (output, pitch) =>
            {
                this.hiss({ type: 'highpass', from: 2400 * pitch, duration: 0.05, volume: 0.5, output })
                this.hiss({ from: 900 * pitch, to: 300, duration: 0.09, volume: 0.6, q: 0.7, output })
                this.note({ type: 'sine', frequency: 190 * pitch, slide: 62, duration: 0.14, volume: 0.6, output })
            },
            // The last bit of glue lets go
            peel: (output, pitch) =>
            {
                this.hiss({ from: 1200 * pitch, to: 5200 * pitch, duration: 0.09, volume: 0.5, q: 2, output })
                this.note({ type: 'sine', frequency: 300 * pitch, slide: 1300 * pitch, duration: 0.07, volume: 0.35, output })
            },
            pop: (output, pitch) =>
            {
                this.note({ type: 'sine', frequency: 340 * pitch, slide: 900 * pitch, duration: 0.07, volume: 0.35, output })
            },
            boing: (output, pitch) =>
            {
                const time = this.context.currentTime
                for(let i = 0; i < 4; i++)
                {
                    this.note({ frequency: (170 + i * 14) * pitch, slide: (330 - i * 26) * pitch, time: time + i * 0.075, duration: 0.1, volume: 0.3 / (i + 1), output })
                }
            },
            plip: (output, pitch) =>
            {
                this.note({ type: 'sine', frequency: 1300 * pitch, slide: 480 * pitch, duration: 0.09, volume: 0.22, output })
            },
            print: (output, pitch) =>
            {
                this.hiss({ from: 2600 * pitch, to: 3800 * pitch, duration: 0.04, volume: 0.09, q: 5, output })
            },
            // A new page in the album
            found: (output, pitch) =>
            {
                const time = this.context.currentTime
                const notes = [523, 659, 784, 1047, 1319]
                for(let i = 0; i < notes.length; i++)
                {
                    this.note({ frequency: notes[i] * pitch, time: time + i * 0.075, duration: 0.32, volume: 0.24, output })
                    this.note({ type: 'sine', frequency: notes[i] * 4 * pitch, time: time + i * 0.075, duration: 0.12, volume: 0.06, output })
                }
            },
            levelUp: (output, pitch) =>
            {
                const time = this.context.currentTime
                const notes = [392, 523, 659, 523, 659, 784, 1047]
                for(let i = 0; i < notes.length; i++)
                {
                    this.note({ frequency: notes[i] * pitch, time: time + i * 0.1, duration: i === 6 ? 0.7 : 0.2, volume: 0.26, output })
                    this.note({ type: 'square', frequency: notes[i] / 2 * pitch, time: time + i * 0.1, duration: 0.12, volume: 0.05, output })
                }
            },
            win: (output, pitch) =>
            {
                const time = this.context.currentTime
                const notes = [659, 784, 880, 1047, 1319, 1568]
                for(let i = 0; i < notes.length; i++)
                {
                    this.note({ frequency: notes[i] * pitch, time: time + i * 0.085, duration: 0.4, volume: 0.24, output })
                }
            },
            lose: (output, pitch) =>
            {
                const time = this.context.currentTime
                const notes = [392, 370, 349, 262]
                for(let i = 0; i < notes.length; i++)
                {
                    this.note({ frequency: notes[i] * pitch, time: time + i * 0.17, duration: 0.3, volume: 0.24, output })
                }
            },
            thunder: (output, pitch) =>
            {
                this.hiss({ type: 'lowpass', from: 420 * pitch, to: 60, duration: 1.1, volume: 0.8, output })
            }
        }
    }

    // A file with this name wins, otherwise the synth
    play(name, { volume = 1, pitch = 1 } = {})
    {
        if(!this.isReady())
        {
            return
        }

        const output = this.createOutput(volume)
        const buffer = this.buffers[name]
        if(buffer instanceof AudioBuffer)
        {
            const source = this.context.createBufferSource()
            source.buffer = buffer
            source.playbackRate.value = pitch
            source.connect(output)
            source.start()
        }
        else
        {
            this.effects[name]?.(output, pitch)
        }
    }

    /**
     * Voice: a buzzing throat through two mouth resonances
     */
    speak(name, { volume = 1, pitch = 1 } = {})
    {
        if(!this.isReady())
        {
            return
        }

        const { syllables, bend, growl, soft, thump, pitch: relative } = SPEECH[name]
        const output = this.createOutput(volume)
        const start = this.context.currentTime + 0.005
        const frequency = this.voice * relative * pitch
        let length = 0
        for(const syllable of syllables)
        {
            length += syllable[2] + 0.02
        }

        const throat = this.context.createOscillator()
        throat.type = soft ? 'triangle' : 'sawtooth'
        throat.frequency.setValueAtTime(frequency, start)
        throat.frequency.linearRampToValueAtTime(frequency * (1 + bend), start + length)

        const envelope = this.context.createGain()
        envelope.gain.setValueAtTime(0, start)

        // A low wobble turns a hum into a growl
        if(growl)
        {
            const wobble = this.context.createOscillator()
            const depth = this.context.createGain()
            wobble.frequency.value = growl
            depth.gain.value = frequency * 0.22
            wobble.connect(depth)
            depth.connect(throat.frequency)
            wobble.start(start)
            wobble.stop(start + length + 0.1)
        }

        const filters = [0, 1].map((index) =>
        {
            const filter = this.context.createBiquadFilter()
            const gain = this.context.createGain()
            filter.type = 'bandpass'
            filter.Q.value = index ? 9 : 5
            gain.gain.value = index ? 0.75 : 1.3
            throat.connect(filter)
            filter.connect(gain)
            gain.connect(envelope)
            return filter
        })
        const chest = this.context.createGain()
        chest.gain.value = 0.12
        throat.connect(chest)
        chest.connect(envelope)
        envelope.connect(output)

        let time = start
        for(const [consonant, vowel, duration] of syllables)
        {
            this.consonant(consonant, time, output)
            if(!vowel) // A word can end on a bare consonant
            {
                time += duration
                continue
            }
            const [first, second] = VOWELS[vowel]
            const glide = consonant === 'y' || consonant === 'r' ? 0.03 : 0.012
            filters[0].frequency.setTargetAtTime(first, time, glide)
            filters[1].frequency.setTargetAtTime(second, time, glide)

            const loud = soft ? 0.34 : 0.55
            const attack = consonant === 's' ? 0.07 : 0.012
            envelope.gain.setTargetAtTime(loud, time + attack, 0.012)
            envelope.gain.setTargetAtTime(consonant ? 0.03 : loud * 0.5, time + duration - 0.02, 0.018)
            time += duration + 0.02
        }
        envelope.gain.setTargetAtTime(0, time - 0.02, 0.03)

        if(thump)
        {
            this.note({ type: 'sine', frequency: 160, slide: 44, time: start, duration: 0.32, volume: 0.8, output })
        }
        throat.start(start)
        throat.stop(time + 0.2)
    }

    consonant(letter, time, output)
    {
        if(letter === 'p' || letter === 'b')
        {
            this.hiss({ type: 'lowpass', from: letter === 'p' ? 1400 : 500, to: 300, time, duration: 0.035, volume: 0.5, output })
        }
        else if(letter === 't' || letter === 'd')
        {
            this.hiss({ type: 'highpass', from: letter === 't' ? 3600 : 1800, time, duration: 0.03, volume: 0.35, output })
        }
        else if(letter === 'k' || letter === 'g')
        {
            this.hiss({ from: letter === 'k' ? 2300 : 1100, time, duration: 0.04, volume: 0.4, q: 2, output })
        }
        else if(letter === 's')
        {
            this.hiss({ from: 4200, to: 5600, time, duration: 0.12, volume: 0.16, q: 1.4, output })
        }
    }

    /**
     * Sticky tape, live: the faster you pull, the louder it crackles
     */
    setPeel()
    {
        this.tape = this.context.createBufferSource()
        this.tape.buffer = this.crackle
        this.tape.loop = true
        this.tapeFilter = this.context.createBiquadFilter()
        this.tapeFilter.type = 'bandpass'
        this.tapeFilter.Q.value = 0.8
        this.tapeFilter.frequency.value = 1500
        this.tapeGain = this.context.createGain()
        this.tapeGain.gain.value = 0
        this.tape.connect(this.tapeFilter)
        this.tapeFilter.connect(this.tapeGain)
        this.tapeGain.connect(this.master)
        this.tape.start()
        this.lastPeel = 0
    }

    peel(progress)
    {
        if(this.context)
        {
            const change = Math.abs(progress - this.lastPeel)
            this.lastPeel = progress
            this.peelLevel = Math.min(1, this.peelLevel * 0.6 + change * 14)
            this.tapeFilter.frequency.setTargetAtTime(1200 + progress * 2800, this.context.currentTime, 0.02)
        }
    }

    /**
     * Toy band
     */
    setTune(name)
    {
        if(this.tune !== name)
        {
            this.tune = name
            this.step = 0
        }
    }

    // Books notes a moment ahead from the frame loop, so there are no timers to clean up
    update()
    {
        if(!this.context || this.context.state !== 'running')
        {
            return
        }

        const now = this.context.currentTime
        this.peelLevel *= 0.86
        this.tapeGain.gain.setTargetAtTime(this.peelLevel * 0.9, now, 0.015)

        if(!this.tune || this.muted)
        {
            return
        }
        const tune = TUNES[this.tune]
        const length = 30 / tune.tempo
        if(this.nextStep < now)
        {
            this.nextStep = now + 0.05
        }
        while(this.nextStep < now + 0.12)
        {
            this.playStep(tune, this.step, this.nextStep, length)
            this.nextStep += length
            this.step = (this.step + 1) % tune.lead.length
        }
    }

    playStep(tune, step, time, length)
    {
        const output = this.band
        const lead = tune.lead[step]
        const bass = tune.bass[step]
        if(lead !== null)
        {
            // Toy piano by day, music box by night
            const frequency = tune.root * 2 ** (lead / 12) * (tune.lull ? 2 : 1)
            this.note({ frequency, time, duration: tune.lull ? 1.2 : 0.24, volume: 0.3, output })
            this.note({ type: 'sine', frequency: frequency * 3.98, time, duration: 0.09, volume: 0.09, output })
        }
        if(bass !== null)
        {
            const frequency = tune.root / 4 * 2 ** (bass / 12)
            this.note({ frequency, slide: frequency * 0.98, time, duration: length * (tune.lull ? 3 : 1.3), volume: 0.5, output })
        }
        const beat = tune.beat[step % (tune.beat.length || 1)]
        if(beat === 'x')
        {
            this.note({ type: 'sine', frequency: 150, slide: 48, time, duration: 0.12, volume: 0.6, output })
        }
        else if(beat === 'o')
        {
            this.hiss({ type: 'highpass', from: 5200, time, duration: 0.05, volume: 0.2, output })
        }
    }

    setMuted(muted)
    {
        this.muted = muted
        if(this.master)
        {
            this.master.gain.value = muted ? 0 : this.volume
            this.setSession()
        }
    }

    destroy()
    {
        window.removeEventListener('pointerdown', this.onGesture, true)
        window.removeEventListener('pointerup', this.onGesture, true)
        window.removeEventListener('click', this.onGesture, true)
        window.removeEventListener('keydown', this.onGesture, true)
        this.canvas.removeEventListener('click', this.onGesture)
        this.time.off('hide.sound')
        this.time.off('show.sound')
        this.context?.close()
    }
}
