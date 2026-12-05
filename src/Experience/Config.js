// Every gameplay number lives here, times are in seconds
export default {
    // Soft pastel palette, robot colours are keyed by the GLB material names
    palette:
    {
        robot:
        {
            Main: '#ffc98f',
            Grey: '#d3c8f4',
            Black: '#4b3f66'
        },
        giftBox:
        {
            box: '#c9b5ff',
            ribbon: '#ff9fb8'
        },
        island:
        {
            top: '#c4ecc9',
            side: '#f7dcc0',
            rim: '#efc6a6',
            rock: '#d9d0ec',
            tuft: '#8fd4a5',
            pad: '#fff1c9',
            padGlow: '#7fe9ff'
        },
        day:
        {
            skyTop: '#9fc4ff',
            skyHorizon: '#ffe6d6',
            skyBottom: '#ffd3c4',
            key: '#ffd7ae',
            hemiSky: '#fff1e6',
            hemiGround: '#e9c7d8'
        },
        night:
        {
            skyTop: '#16163a',
            skyHorizon: '#47407a',
            skyBottom: '#2a2550',
            key: '#9ab0ff',
            hemiSky: '#6d71b8',
            hemiGround: '#352c55'
        },
        blobShadow: '#5c4a70'
    },

    // Lighting and post-processing
    render:
    {
        toneMapping: 'neutral', // neutral, aces or agx
        toneMappingExposure: 1.0,
        keyIntensity: 2.2,
        hemiIntensity: 1.1,
        nightKeyIntensity: 0.35,
        nightHemiIntensity: 0.45,
        environmentIntensity: 0.3,
        fogNear: 24,
        fogFar: 60,
        toonSteps: [0.45, 0.68, 0.86, 1],
        bloom: { strength: 0.45, radius: 0.5, threshold: 1.1 },
        postMinWidth: 700 // Smaller screens skip post-processing
    },

    // Time
    time:
    {
        maxDelta: 100 // ms, a long frame never counts for more than this
    },

    // Battery
    battery:
    {
        max: 100,
        drainPerSecond: 100 / 300, // Empty in about 5 minutes
        lowThreshold: 30,
        lowReset: 35
    },

    // Hatching
    hatch:
    {
        delay: 8, // Wobble time before the box opens
        soundOffset: 0.42 // Pop sound after the open animation starts
    },

    // Mess
    mess:
    {
        spawnInterval: 15,
        minSpacing: 0.8,
        maxAttempts: 8
    },

    // Pet
    pet:
    {
        scale: 1.05,
        crossFade: 0.4,
        emoteFade: 0.5,
        breathSpeed: 2.4,
        breathAmount: 0.014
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

    // Log
    log:
    {
        maxEntries: 5
    }
}
