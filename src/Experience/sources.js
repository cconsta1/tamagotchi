import { art, FACES, FOODS } from './Art/Art.js'

// Every asset the experience loads.
// Stickers are drawn in Art.js and rasterized here. 'split' keeps the white border in its
// own texture, for pieces that overlap others and must share one outline (the pet).
// Audio entries are optional: a sound with a path replaces the synthesized effect of the
// same name in Sound.js, path: null is an empty slot and the synth plays instead
const sticker = (name, piece, size = 256, split = false) => ({ name, type: 'sticker', piece, size, split })

const items = [...FOODS, 'soap', 'ball', 'moon', 'storm', 'cloud', 'star', 'heart', 'bubble', 'drop', 'poop']

export default [
    // Stickers
    ...items.map((name) => sticker(name, art.item(name), 320)),
    ...FACES.map((name) => sticker(`face-${name}`, art.face(name), 512, true)),
    ...FOODS.map((name) => sticker(`thought-${name}`, art.thought(name), 384)),
    sticker('shell', art.egg(), 768),
    sticker('storm-grumpy', art.storm('grumpy'), 768),
    sticker('storm-hurt', art.storm('hurt'), 768),
    sticker('storm-glad', art.storm('glad'), 768),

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
