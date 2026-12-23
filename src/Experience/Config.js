// The sticker palette. style.css mirrors these as CSS variables: change both together
const swatch = {
    ink: '#17276b',
    white: '#ffffff',
    yellow: '#ffd90f',
    blue: '#25b4ee',
    pink: '#ff7fae',
    red: '#ff4a5e',
    sheet: '#eaf2fb',
    print: '#cfdef0',
    hole: '#c3d4ea',
    paper: '#f1ead8',
    edge: '#b9cdea'
}

// Every gameplay number lives here. Times are in seconds, lengths in world units
export default {
    palette:
    {
        swatch,
        // What each scene does to the set and its lights.
        // sun: colour, strength. ambient: sky, ground, strength. lamp (over the sheet): colour, strength, fill
        scenes:
        {
            day: { sky: swatch.blue, horizon: '#a4e2ff', near: swatch.yellow, far: swatch.pink, grass: '#37a34c', blades: '#26833c', leaves: '#2fae5b', sun: ['#fff0d2', 2.7], ambient: ['#d4efff', '#7fcf86', 0.95], lamp: ['#ffffff', 1.7, 1.35], reflections: 0.5 },
            night: { sky: '#232c86', horizon: '#5546c4', near: '#5a4fd0', far: '#7a5fd8', grass: '#3f9f94', blades: '#2f8580', leaves: '#2c7f86', sun: ['#b9c4ff', 1.7], ambient: ['#8d97ff', '#3c5f9c', 1.15], lamp: ['#c9d0ff', 1.3, 1], reflections: 0.32 },
            storm: { sky: '#3a30bf', horizon: '#8a5cf0', near: '#6a55e8', far: '#8a5fe0', grass: '#ff8a55', blades: '#e0663a', leaves: '#d9563f', sun: ['#ffe9d6', 2.4], ambient: ['#c8c2ff', '#ff9d7a', 1], lamp: ['#ffffff', 1.6, 1.2], reflections: 0.45 }
        },
        storm: { grumpy: '#8f96c8' },
        word: { front: '#ffd90f', side: '#ff4f87', outline: swatch.ink },
        shadow: { colour: swatch.ink, opacity: 0.2 }
    },

    time:
    {
        maxDelta: 100 // ms, a long frame never counts for more than this
    },

    // The eye sits this far back and this high. A drag can push it around by orbit
    camera:
    {
        distance: 14,
        height: 2.6,
        near: 2,
        far: 120,
        sway: 1.6,
        orbit: [7, 3],
        orbitHold: 1.6 // Seconds before it drifts back
    },

    // How the scene fits any screen: the play area always holds at least this much world
    stage:
    {
        minWidth: 5.8,
        minHeight: 7,
        stormHeight: 9.4, // The storm needs room to throw
        artUnit: 0.0112, // World units per art unit
        groundY: - 1.75, // Top of the hill
        hillHeight: 2.1,
        hillWidth: 7.4, // Half width, narrower screens get less
        hillDepth: 6.5,
        shadowSize: 2048,
        sceneFade: 0.9
    },

    // Sticker behaviour
    sticker:
    {
        halo: 9, // White border, in art units
        roughness: 0.32,
        curlRadius: 0.16,
        detach: 0.72, // Times the sticker's size: pull this far and it comes off
        follow: 20, // How tightly a held sticker follows the finger
        touchLift: 0.6, // Held above the finger, so a thumb never hides it
        liftScale: 1.18,
        heldZ: 0.7, // Lifted off the page
        restShadow: [0.04, - 0.06],
        liftShadow: [0.2, - 0.34]
    },

    sheet:
    {
        items: ['berry', 'rice', 'corn', 'egg', 'soda', 'cactus', 'ramen', 'floss', 'soap', 'ball', 'moon', 'storm'],
        refill: 1.4, // Until a used sticker is printed again
        fill: 0.92 // How much of its slot a sticker takes
    },

    stats:
    {
        names: ['tummy', 'fun', 'clean', 'rest'],
        max: 100,
        start: { tummy: 60, fun: 70, clean: 100, rest: 90 },
        decay: { tummy: 0.28, fun: 0.2, clean: 0.1, rest: 0.16 }, // Points per second
        low: 25, // 'low' event under this
        lowReset: 32, // ...and re-armed above this

        // How stats drag each other down
        messCleanDrain: 0.07, // Extra loss per mess per second
        lowRestFun: 2,
        lowTummyFun: 1.5,
        lowTummyRest: 1.3,
        lowCleanFun: 1.3,

        // Sleeping
        sleepRest: 2.6, // Gained per second
        sleepDecay: 0.35 // Other stats decay slower
    },

    actions:
    {
        feed: { tummy: 30, fun: 3 },
        craved: { tummy: 38, fun: 16 },
        pet: { fun: 6 },
        ball: { fun: 7, rest: - 1 },
        word: { fun: 4 },
        mess: { clean: 14, fun: 2 }
    },

    // Neglect: an empty tummy or no rest for this long and the pet comes unstuck
    neglect:
    {
        deathAfter: 90,
        warnAfter: 30,
        recoverRate: 2,
        revive: { tummy: 45, fun: 40, clean: 60, rest: 50 },
        rubs: 3 // Rubs to stick it back on
    },

    stages:
    [
        { name: 'baby', scale: 0.8, minAge: 0, minCare: 0 },
        { name: 'kid', scale: 0.9, minAge: 240, minCare: 45 },
        { name: 'adult', scale: 1, minAge: 720, minCare: 55 }
    ],

    care:
    {
        start: 70,
        smoothing: 0.01
    },

    mood:
    {
        sadBelow: 25,
        surpriseFade: 1.5,
        angerFade: 0.35
    },

    offline:
    {
        rate: 0.05,
        maxSeconds: 60 * 60 * 12,
        floor: 10
    },

    storage:
    {
        key: 'neo-pet-lab',
        version: 2, // 2: sticker looks, new stats plus the album
        interval: 5
    },

    pet:
    {
        walkSpeed: 1.7,
        idleTime: [2.5, 6],
        blinkTime: [1.8, 4.5],
        look: [0.6, 0.35], // Radians the head turns toward what it watches
        modelScale: 0.56,
        height: 2.45, // Soles to the top of the head, fully grown
        radius: 1.05,
        mouthZ: 0.95, // Where a snack lands, in front of the body
        reach: 1.55, // Drop a sticker this close to the pet and it lands on it
        jumpReach: 2.6, // Snacks stuck higher than this get a trampoline hop
        pokeWindow: 2.5,
        pokeLimit: 6,
        annoyFun: - 6,
        cravingTime: [9, 16],
        growlTime: 9,
        snoreTime: 3.2,
        scrubPerUnit: 5 // Clean gained per unit rubbed with the soap
    },

    // The robot itself, in the model's own units (it stands 4.4 tall)
    robot:
    {
        face: { radius: 1.36, scale: 1.02, y: 0.5 },
        patch: { position: [0, 0.72, 0.6], scale: 0.42 },
        hatY: 1.28,
        once: ['Death', 'Jump', 'Sitting', 'Standing'], // Clips that hold their last frame
        // The body takes these from the snack it is made of
        looks:
        {
            none: { main: '#ff8a2b', trim: '#fff3dc' },
            berry: { main: '#ff3f58', trim: '#fff3dc' },
            rice: { main: '#ffffff', trim: '#33437f' },
            corn: { main: '#ffcc1c', trim: '#2fae5b' },
            egg: { main: '#fff6e2', trim: '#ffb400' },
            soda: { main: '#36d694', trim: '#fff3dc' },
            cactus: { main: '#2fb45c', trim: '#ff9a3d' },
            ramen: { main: '#ff6a4d', trim: '#ffe08a' },
            floss: { main: '#8fd6ff', trim: '#ffb0d4' }
        }
    },

    mess:
    {
        digestDelay: 7,
        max: 5,
        flick: 1.2 // Pull a mess this far and it is gone
    },

    // Sound words: solid letters with weight. The ball shares their physics
    words:
    {
        max: [2, 4], // At once, on a narrow stage and a wide one
        narrow: 8,
        life: 10, // Seconds on the ground before a word peels away
        gravity: 15,
        bounce: 0.52,
        friction: 1.6,
        maxSpeed: 19,
        loud: 2.2, // Impact speed that makes a sound
        size: 0.92, // Of the lettering's em, capitals are about two thirds of it
        depth: 0.26,
        tilt: [- 0.12, 0.28],
        tapHop: 6.5,
        ballRadius: 0.55,
        ballLife: 25
    },

    // Earlier forms that hang around on the hill
    friends:
    {
        scale: 0.27, // Of the model
        z: - 1.7,
        wideStage: 8 // The second one needs this much room
    },

    storm:
    {
        minRest: 20,
        duration: 35,
        health: 12,
        intro: 1.1,
        shoutEvery: 1.05,
        maxWords: 5,
        points: 10,
        comboWindow: 3.2,
        maxMultiplier: 4,
        timeBonus: 5,
        gravity: 10,
        aim: 0.7, // How much an upward throw bends toward the cloud
        hitRadius: 1.35,
        dropEvery: [1.5, 0.75],
        dropSpeed: 4.2,
        funBase: 10,
        funPerPoint: 0.07,
        funMax: 40,
        cost: { tummy: - 6, rest: - 9 }
    },

    pointer:
    {
        clickMaxMove: 10, // Pixels, more than this is a drag
        idleLook: 3
    },

    particles:
    {
        max: 40,
        gravity: 9
    },

    sound:
    {
        volume: 0.8,
        music: 0.34,
        limiter: { threshold: - 8, ratio: 12, release: 0.15 },
        growlVolume: 0.8,
        voice: { baby: 430, kid: 350, adult: 290 } // Hz, the pet's voice drops as it grows
    },

    captions:
    {
        base: 2.4, // Seconds on screen, plus a bit per character
        perCharacter: 0.05
    }
}
