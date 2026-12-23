import { art, FACES, FOODS } from './Art/Art.js'

// Every asset the experience loads.
// Stickers are drawn in Art.js, rasterized and inflated here: puff is how far they swell.
// Audio entries are optional: a sound with a path replaces the synthesized effect of the
// same name in Sound.js, path: null is an empty slot and the synth plays instead
const sticker = (name, piece, size = 320, options = {}) => ({ name, type: 'sticker', piece, size, ...options })

const items = [...FOODS, 'soap', 'ball', 'moon', 'storm', 'poop']
const moods = ['grumpy', 'hurt', 'glad']

export default [
    // The robot
    { name: 'robot', type: 'gltf', path: 'models/RobotExpressive/RobotExpressive.glb' },

    // Stickers
    ...items.map((name) => sticker(name, art.item(name))),
    ...FACES.map((name) => sticker(`face-${name}`, art.face(name), 512, { puff: 0.1, screen: name !== 'happy', border: false })),
    ...FOODS.map((name) => sticker(`thought-${name}`, art.thought(name), 384, { puff: 0.2 })),
    ...moods.map((name) => sticker(`storm-${name}`, art.storm(name), 384, { puff: 0.02, border: false })),
    sticker('shell', art.egg(), 768, { puff: 0.75 }),

    // Sounds
    { name: 'slap', type: 'audio', path: null },
    { name: 'peel', type: 'audio', path: null },
    { name: 'pop', type: 'audio', path: null },
    { name: 'boing', type: 'audio', path: null },
    { name: 'plip', type: 'audio', path: null },
    { name: 'found', type: 'audio', path: null },
    { name: 'levelUp', type: 'audio', path: null },
    { name: 'win', type: 'audio', path: null },
    { name: 'lose', type: 'audio', path: null }
]
