// Every gameplay number lives here, times are in seconds
export default {
    // Colours
    palette:
    {
        robot: ['#ffb3ba', '#bae1ff', '#ffffba', '#baffc9', '#ffd9ba', '#e0bbff'],
        giftBox: ['#ffaec9', '#ffd3ba', '#baffd8', '#b4e7ff', '#dfc4ff'],
        background: '#fdf1e2',
        backgroundDusk: '#f6e0cc',
        fog: '#f8e7d4'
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
        emoteFade: 0.5
    },

    // Camera
    camera:
    {
        fov: 44,
        position: [-9, 5.4, 16],
        target: [0, 2, 0],
        minDistance: 6,
        maxDistance: 18
    },

    // Log
    log:
    {
        maxEntries: 5
    }
}
