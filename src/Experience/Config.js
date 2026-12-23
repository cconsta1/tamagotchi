// The sticker palette. style.css mirrors these as CSS variables: change both together
const swatch = {
    ink: '#17276b',
    white: '#ffffff',
    yellow: '#ffd90f',
    blue: '#25b4ee',
    pink: '#ff7fae',
    red: '#ff4a5e',
    grass: '#5fd06b',
    sheet: '#eaf2fb',
    print: '#cfdef0',
    hole: '#c3d4ea',
    paper: '#dbe6f3'
}

// Every gameplay number lives here. Times are in seconds, lengths in world units
export default {
    palette:
    {
        swatch,
        // The sky is two colours of paper. Each scene swaps the pair and tints the stickers
        scenes:
        {
            day: { base: swatch.blue, shard: swatch.yellow, tint: '#ffffff', grass: swatch.grass },
            night: { base: '#2a2f8c', shard: '#443bb0', tint: '#b9c0ff', grass: '#3f8f8a' },
            storm: { base: '#3a2bd6', shard: '#5a49f5', tint: '#ffffff', grass: '#ff7a4d' }
        },
        word: { front: '#ffe11f', side: '#ff4f87', outline: swatch.ink, halo: swatch.white, reading: swatch.white },
        shadow: { colour: swatch.ink, opacity: 0.2 }
    },

    time:
    {
        maxDelta: 100 // ms, a long frame never counts for more than this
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
        parallax: 0.12,
        sceneFade: 0.9
    },

    // Sticker behaviour
    sticker:
    {
        halo: 9, // White border, in art units
        curlRadius: 0.13,
        detach: 0.72, // Times the sticker's size: pull this far and it comes off
        follow: 20, // How tightly a held sticker follows the finger
        touchLift: 0.6, // Held above the finger, so a thumb never hides it
        liftScale: 1.18,
        restShadow: [0.05, - 0.08],
        liftShadow: [0.16, - 0.3]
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
        version: 2, // 2: Peta Peta, new stats plus the album
        interval: 5
    },

    pet:
    {
        walkSpeed: 1.7,
        stepRate: 9,
        idleTime: [2.5, 6],
        blinkTime: [1.8, 4.5],
        look: 9, // Art units the face slides toward what it watches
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

    mess:
    {
        digestDelay: 7,
        max: 5,
        flick: 1.2 // Pull a mess this far and it is gone
    },

    // Sound words: solid letters with weight. The ball shares their physics
    words:
    {
        max: 4,
        life: 10, // Seconds on the ground before a word peels away
        gravity: 15,
        bounce: 0.52,
        friction: 1.6,
        maxSpeed: 19,
        loud: 2.2, // Impact speed that makes a sound
        size: 0.8, // Letter height
        reading: 0.26, // Height of the small reading under it
        depth: 0.34,
        tilt: [- 0.2, 0.3],
        tapHop: 6.5,
        ballRadius: 0.55,
        ballLife: 25
    },

    // Earlier forms that hang around on the hill
    friends:
    {
        scale: 0.5,
        stand: 0.42, // Middle of the sticker above the grass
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
