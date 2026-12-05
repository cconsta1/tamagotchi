// Every asset the experience loads. Audio entries are optional:
// a sound with a path replaces the synthesized effect of the same name in Sound.js,
// a sound with path: null is an empty slot and the synth plays instead
export default [
    // Models
    {
        name: 'robotModel',
        type: 'gltfModel',
        path: 'models/RobotExpressive/RobotExpressive.glb'
    },
    {
        name: 'giftBoxModel',
        type: 'gltfModel',
        path: 'models/GiftBox/gift_loot_box_thing_wip.glb'
    },

    // Sounds
    { name: 'pop', type: 'audio', path: 'sounds/pop.wav' },
    { name: 'chirp', type: 'audio', path: null },
    { name: 'eat', type: 'audio', path: null },
    { name: 'wipe', type: 'audio', path: null },
    { name: 'coin', type: 'audio', path: null },
    { name: 'sad', type: 'audio', path: null },
    { name: 'annoyed', type: 'audio', path: null },
    { name: 'levelUp', type: 'audio', path: null },
    { name: 'shake', type: 'audio', path: null },
    { name: 'hatch', type: 'audio', path: null },
    { name: 'whoosh', type: 'audio', path: null }
]
