// Seven pastel hues plus ink, so every prop reads as one set
// style.css mirrors these as CSS variables: change both together
const swatch = {
    cream: '#fff1c9',
    sand: '#f7dcc0',
    peach: '#ffc98f',
    pink: '#ff9fb8',
    lilac: '#d3c8f4',
    mint: '#c4ecc9',
    aqua: '#7fe9ff',
    ink: '#4b3f66'
}

// Deeper tones of the same hues, for small details that sit on the base colour
const deep = {
    sand: '#efc6a6',
    mint: '#8fd4a5'
}

// Every gameplay number lives here, times are in seconds
export default {
    // Robot colours are keyed by the GLB material names
    palette:
    {
        swatch,
        deep,
        outline: swatch.ink,
        robot:
        {
            Main: swatch.peach,
            Grey: swatch.lilac,
            Black: swatch.ink
        },
        robotDead: '#9d97ad', // Powered down grey, blended over the robot colours
        egg:
        {
            top: swatch.cream,
            bottom: swatch.lilac,
            seam: swatch.pink,
            crack: swatch.aqua, // Emissive, pushed by render.glow so it blooms
            screen: swatch.ink,
            heart: swatch.pink,
            nest: deep.sand
        },
        flash: swatch.cream,
        island:
        {
            top: swatch.mint,
            side: swatch.sand,
            rim: deep.sand,
            rock: deep.sand, // Warm and round, so rocks never look like a spent cell
            tuft: deep.mint,
            pad: swatch.cream,
            padGlow: swatch.aqua
        },
        food:
        {
            body: swatch.peach,
            cap: swatch.lilac,
            glow: swatch.aqua
        },
        // A dead twin of the snack: dark body, lilac cap, hazard band
        mess:
        {
            body: swatch.ink,
            cap: swatch.lilac,
            band: '#ffd84a' // Hazard yellow, the one colour outside the swatch
        },
        miniGame:
        {
            bolt: swatch.peach,
            gear: swatch.ink // Dark, so hazards never read as prizes
        },
        day:
        {
            skyTop: '#9fc4ff',
            skyHorizon: '#ffe6d6',
            skyBottom: '#ffd3c4',
            key: '#ffd7ae',
            hemiSky: '#fff1e6',
            hemiGround: '#e9c7d8',
            rim: swatch.aqua
        },
        // Lavender moonlight rather than navy, so the robot stays readable
        night:
        {
            skyTop: '#232a66',
            skyHorizon: '#6b5fb0',
            skyBottom: '#3a3373',
            key: '#b8c4ff',
            hemiSky: '#a3a8ec',
            hemiGround: '#5c4f8a',
            rim: swatch.aqua
        },
        blobShadow: swatch.ink
    },

    // Lighting and post-processing
    render:
    {
        toneMapping: 'neutral', // neutral, aces or agx
        toneMappingExposure: 1.0,
        keyIntensity: 2.2,
        hemiIntensity: 1.1,
        nightKeyIntensity: 0.85,
        nightHemiIntensity: 0.9,
        nightRimIntensity: 2, // Back light that outlines the robot at night, off by day
        // Key light shadow: a tight box around the island keeps the texels small
        shadow: { mapSize: 2048, extent: 9.5, bias: - 0.0004, normalBias: 0.02 },
        toonSteps: [0.5, 0.78, 1], // Three hard bands: shadow, terminator, lit
        skyBands: { top: 0.12, bottom: - 0.12 }, // Heights where the flat sky bands meet
        // Lit toon surfaces peak near 1, so only colours pushed by glow get past the threshold
        bloom: { strength: 0.25, radius: 0.2, threshold: 1.4 },
        glow: 2.4, // Colour multiplier for emissive bits: pad ring, snack band, bolts
        outlineWidth: 0.035, // World units, inverted hull around the pet and props
        postMinWidth: 700 // Smaller screens skip post-processing
    },

    // Time
    time:
    {
        maxDelta: 100 // ms, a long frame never counts for more than this
    },

    // Stats: Fuel (hunger), Joy (happiness), Shine (hygiene), Charge (energy)
    stats:
    {
        names: ['fuel', 'joy', 'shine', 'charge'],
        max: 100,
        start: { fuel: 80, joy: 75, shine: 100, charge: 90 },
        decay: { fuel: 0.28, joy: 0.2, shine: 0.1, charge: 0.16 }, // Points per second
        low: 25, // 'low' event under this
        lowReset: 32, // ...and re-armed above this

        // How stats drag each other down
        messShineDrain: 0.07, // Extra Shine loss per mess per second
        lowChargeJoy: 2, // Joy decay multiplier while Charge is low
        lowFuelJoy: 1.5,
        lowFuelCharge: 1.3,
        lowShineJoy: 1.3,

        // Sleeping
        sleepCharge: 2.2, // Charge gained per second
        sleepDecay: 0.35 // Other stats decay slower
    },

    // What the actions give and cost
    actions:
    {
        feed: { fuel: 35 },
        clean: { shine: 100 }
    },

    // Neglect: Fuel or Charge stuck at 0 this long kills the pet
    neglect:
    {
        deathAfter: 90,
        warnAfter: 30,
        recoverRate: 2 // Neglect time melts this many times faster once fixed
    },

    // Life stages, entered once old enough and well cared for
    stages:
    [
        { name: 'baby', scale: 0.62, minAge: 0, minCare: 0 },
        { name: 'kid', scale: 0.85, minAge: 240, minCare: 45 },
        { name: 'adult', scale: 1.05, minAge: 720, minCare: 55 }
    ],

    // Care quality is a slow moving average of the stats
    care:
    {
        start: 70,
        smoothing: 0.01 // Fraction per second
    },

    // Mood shown on the face
    mood:
    {
        sadBelow: 45, // The lowest of Fuel, Joy and Charge under this starts looking sad
        surpriseFade: 1.5, // Per second
        angerFade: 0.35
    },

    // Time spent away
    offline:
    {
        rate: 0.05, // Stats decay at 5% speed while the tab is closed
        maxSeconds: 60 * 60 * 12,
        floor: 10 // Never drops a stat below this offline, so the pet cannot die away
    },

    // Save
    storage:
    {
        key: 'neo-pet-lab',
        version: 1,
        interval: 5
    },

    // Hatching
    hatch:
    {
        taps: 3, // Taps to crack the egg open, one seam segment each
        autoTapInterval: 0.45, // The Deploy button taps for you at this pace
        popHold: 0.25, // Held breath between the last tap and the pop
        revealDelay: 0.3, // From the pop to the robot springing out; the hatch jingle lands on it
        eggHeight: 1.6, // Egg units: the whole egg is scaled by eggToRobot
        eggRadius: 0.62, // Widest point
        eggTaper: 0.12, // How much fuller the bottom is than the top
        seamHeight: 0.82, // Where the two halves split
        seamWidth: 0.12,
        seamTeeth: 9,
        screenHeight: 1.12, // Centre of the LCD window
        nestRadius: 0.48,
        nestTube: 0.12,
        eggToRobot: 1.3, // Egg height over the baby robot's measured height; the egg units above scale with it
        flashSize: 5 // Pop flash sprite, in egg units
    },

    // Bolt Catch mini-game
    miniGame:
    {
        duration: 20, // Seconds per round
        countdown: 3, // 3, 2, 1, go
        countdownStep: 0.6,
        minCharge: 20, // Too tired to play under this
        lane: 5, // Half width of the play lane, narrower on portrait screens
        laneZ: 1.2,
        dropHeight: 9,
        catchHeight: 2.6, // Times the pet scale: where bolts get caught
        catchRadius: 0.9, // Times the pet scale, at least this
        spawnInterval: [0.6, 0.32], // Start of the round to the end
        fallSpeed: [4.2, 7.2],
        gearChance: [0.12, 0.32],
        moveSpeed: 11, // Max units per second
        followSharpness: 14,
        stun: 0.6, // Seconds frozen after a gear
        points: 10,
        comboStep: 4, // Every this many catches in a row adds x1
        maxMultiplier: 4,
        gearPenalty: 15,
        joyBase: 6, // Joy at the end: base plus a bit per point
        joyPerPoint: 0.08,
        joyMax: 35,
        cost: { fuel: - 6, charge: - 10 },
        camera:
        {
            position: [0, 3.6, 17],
            target: [0, 2.2, 1.2]
        }
    },

    // Mess: spent cells, one per meal plus one now and then
    mess:
    {
        spawnInterval: 18, // Simulation seconds
        digestDelay: 6, // Simulation seconds from a meal to its spent cell
        dropDistance: 1.4, // Behind the robot
        launchHeight: 2, // Robot model units: the cell pops out at its hip
        launchLift: 0.5, // Extra hop before it falls
        retryDelay: 2, // Simulation seconds before trying again when there is no room
        smokeInterval: 1.5,
        wobbleInterval: 0.5,
        max: 6,
        wipeShine: 12, // Shine per mess wiped by hand
        minSpacing: 1.3,
        maxAttempts: 12
    },

    // Snack
    food:
    {
        dropHeight: 6,
        eatDistance: 1.4, // Release a dragged snack this close to eat it at once
        hoverHeight: 0.9
    },

    // Petting
    petting:
    {
        joy: 6,
        window: 2.5, // Seconds
        annoyAfter: 5, // This many pokes inside the window is too many
        annoyJoy: - 6
    },

    // Sleep
    sleep:
    {
        wakeEarlyBelow: 80, // Waking under this Charge costs Joy
        wakeEarlyJoy: - 8,
        zzzInterval: 1.1,
        lightsDuration: 2.5
    },

    // Pet
    pet:
    {
        crossFade: 0.35,
        emoteFade: 0.25,
        expressionSpeed: 4,
        breathSpeed: 2.4,
        breathAmount: 0.014,
        walkSpeed: 1.9, // Units per second at scale 1
        turnSpeed: 7,
        arriveDistance: 0.25,
        idleTime: [2.5, 6],
        dustInterval: 0.28,
        lookYaw: 1.0, // Radians the head turns at most
        lookPitch: 0.4,
        lookSpeed: 6,
        hoverSquash: 0.06,
        deadFade: 1.2, // Seconds to power down
        deadTint: 0.75, // How far the colours go toward the dead grey
        deadDroop: 0.55, // Radians the head hangs forward
        blobShadowSize: 2, // Times the stage scale
        floorSharpness: 10, // How fast the feet follow a step up onto the pad
        blobShadowOpacity: 0.22
    },

    // Pointer
    pointer:
    {
        clickMaxMove: 8, // Pixels, more than this is a drag
        idleLook: 3 // Seconds without moving before the pet looks back at the camera
    },

    // Camera
    camera:
    {
        fov: 40,
        position: [- 8.5, 6.5, 14.5],
        target: [0, 1.2, 0],
        minDistance: 6,
        maxDistance: 18
    },

    // Chiptune sound, all synthesized
    sound:
    {
        volume: 0.45, // Master, before the limiter
        limiter: { threshold: - 6, ratio: 20, release: 0.12 }, // dB: keeps stacked squares from clipping
        alertCooldown: 60 // Seconds before the low stat alert may beep again
    },

    // Log and speech bubble
    log:
    {
        maxEntries: 6,
        bubbleBase: 1.8, // Seconds on screen, plus a bit per character
        bubblePerChar: 0.045
    },

    // Vintage HUD
    hud:
    {
        segments: 5 // Chunky LCD blocks or hearts per stat
    }
}
