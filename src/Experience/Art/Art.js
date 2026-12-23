// Every drawing in the game, as SVG. Pure strings: the 3D side rasterizes them into
// textures and the UI drops them straight into the page, so both always match
const INK = '#17276b'
const WHITE = '#ffffff'
const YELLOW = '#ffd90f'
const PINK = '#ff7fae'
const RED = '#ff4a5e'
const GREEN = '#2fb457'
const BLUE = '#25b4ee'

const line = (width = 7, colour = INK) => `stroke="${colour}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"`

// Boxes are [x, y, width, height] in art units
const ITEM_BOX = [- 100, - 100, 200, 200]
const FACE_BOX = [- 112, - 66, 224, 132]
const EGG_BOX = [- 150, - 180, 300, 360]
const STORM_BOX = [- 120, - 70, 240, 150]
const BUBBLE_BOX = [- 130, - 110, 260, 230]

/**
 * Food: what a snack looks like, and what it does to whoever eats it
 */
const star = (fill, stroke = '') => `<path d="M0,-56 L17,-19 L57,-15 L27,12 L36,52 L0,31 L-36,52 L-27,12 L-57,-15 L-17,-19Z" fill="${fill}" ${stroke}/>`
const seeds = (points) => points.map(([x, y]) => `<path d="M${x},${y - 7} q7,9 0,14 q-7,-5 0,-14z" fill="#ffe27a"/>`).join('')
const fluff = (fill) => `<path d="M-58,26 q-20,-34 12,-42 q6,-40 46,-32 q34,-14 46,20 q30,4 18,40 q-2,14 -18,14 h-86 q-14,0 -18,0z" fill="${fill}" ${line()}/>`

const items = {
    berry: `<path d="M0,62 C-60,30 -66,-34 -34,-42 Q0,-52 34,-42 C66,-34 60,30 0,62Z" fill="${RED}" ${line()}/>${seeds([[- 26, - 10], [0, - 20], [26, - 10], [- 14, 14], [14, 14], [0, 36]])}<path d="M0,-30 L-46,-32 Q-28,-48 -20,-58 Q0,-50 0,-68 Q0,-50 20,-58 Q28,-48 46,-32Z" fill="${GREEN}" ${line()}/>`,
    rice: `<path d="M0,-58 Q14,-58 24,-40 L60,26 Q68,54 38,54 H-38 Q-68,54 -60,26 L-24,-40 Q-14,-58 0,-58Z" fill="${WHITE}" ${line()}/><path d="M-24,54 V12 H24 V54Z" fill="${INK}"/><path d="M-20,-14 q6,8 10,0 M10,-14 q6,8 10,0" fill="none" ${line(6)}/>`,
    corn: `<path d="M0,-66 Q34,-50 32,10 Q30,50 0,58 Q-30,50 -32,10 Q-34,-50 0,-66Z" fill="${YELLOW}" ${line()}/><path d="M-30,-22 H30 M-32,2 H32 M-11,-56 V30 M11,-56 V30" stroke="#f0a800" stroke-width="5"/><path d="M0,64 Q-58,44 -44,-22 Q-14,10 0,64 Q14,10 44,-22 Q58,44 0,64Z" fill="${GREEN}" ${line()}/>`,
    egg: `<path d="M-58,0 q-10,-46 34,-46 q26,-22 50,4 q44,2 34,42 q8,44 -36,40 q-28,22 -48,0 q-42,6 -34,-40z" fill="${WHITE}" ${line()}/><circle cx="2" cy="-2" r="24" fill="#ffb400" ${line()}/><path d="M-8,-10 q4,-8 12,-6" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>`,
    soda: `<path d="M-32,-30 H32 L24,58 H-24Z" fill="#4fdd9a" ${line()}/><path d="M-34,-30 q0,-32 34,-32 q34,0 34,32z" fill="#fffbe0" ${line()}/><path d="M16,-56 L30,-86" ${line(8)}/><circle cx="-6" cy="-62" r="12" fill="${RED}" ${line(6)}/><circle cx="-8" cy="6" r="5" fill="#fff"/><circle cx="8" cy="28" r="6" fill="#fff"/>`,
    cactus: `<path d="M-18,30 V-36 q0,-24 18,-24 q18,0 18,24 V-6 q14,2 14,-10 v-10 q0,-10 12,-10 q12,0 12,12 v14 q0,28 -38,28 V30Z" fill="#46c46a" ${line()}/><path d="M-34,28 H34 L26,62 H-26Z" fill="#ff9a3d" ${line()}/>`,
    ramen: `<g transform="translate(-4 8) scale(.9)"><path d="M-66,-10 H66 Q62,54 24,56 H-24 Q-62,54 -66,-10Z" fill="${RED}" ${line()}/><path d="M-62,-12 q8,-34 34,-26 q14,-22 38,-10 q26,-10 32,10 q18,4 20,26z" fill="#ffe08a" ${line()}/><circle cx="-18" cy="-30" r="15" fill="#fff" ${line(6)}/><circle cx="-18" cy="-30" r="6" fill="#ffb000"/><path d="M20,-34 L64,-76 M34,-30 L78,-66" ${line()}/><path d="M-44,16 h14 v14 h14 v-14 h14 v14 h14 v-14 h14 v14 h14" fill="none" stroke="#fff" stroke-width="6"/></g>`,
    floss: `<path d="M-14,14 L0,72 L14,14Z" fill="#fff6d8" ${line()}/><g transform="translate(0 -14)">${fluff('#ffb8d8')}<path d="M-26,-8 q10,-14 24,-4 M10,8 q14,8 24,-6" fill="none" ${line(6, '#ff7fae')}/></g>`,

    // Tools
    soap: `<rect x="-54" y="-26" width="108" height="68" rx="26" fill="#9be7ff" ${line()}/><path d="M-32,4 q0,-14 16,-14" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/><circle cx="-30" cy="-46" r="16" fill="#fff" ${line(6)}/><circle cx="8" cy="-56" r="22" fill="#fff" ${line(6)}/><circle cx="44" cy="-42" r="12" fill="#fff" ${line(6)}/>`,
    ball: `<circle r="54" fill="${PINK}" ${line()}/><path d="M-54,0 Q0,26 54,0 M0,-54 Q-28,0 0,54" fill="none" ${line(6)}/><g transform="scale(.44)">${star(YELLOW, line(12))}</g>`,
    moon: `<path d="M20,-54 Q-50,-50 -50,6 Q-44,58 14,56 Q44,54 54,28 Q8,40 -2,2 Q-6,-34 20,-54Z" fill="${YELLOW}" ${line()}/><path d="M-32,6 q7,8 14,0" fill="none" ${line(6)}/>`,
    storm: `<g transform="translate(0 -12)">${fluff('#8f96c8')}<path d="M-30,-10 l16,7 M30,-10 l-16,7" ${line()}/><path d="M-9,14 q9,-9 18,0" fill="none" ${line(6)}/></g><path d="M8,30 L-14,58 H2 L-8,84 L26,48 H8 L20,30Z" fill="${YELLOW}" ${line(6)}/>`,

    poop: `<path d="M-52,54 q-26,-4 -20,-28 q6,-16 22,-16 q-12,-26 14,-34 q-6,-30 34,-40 q-4,18 12,24 q18,12 6,30 q28,4 22,24 q24,4 20,24 q-4,18 -26,16z" fill="#c98a55" ${line()}/><circle cx="-18" cy="20" r="6" fill="${INK}"/><circle cx="18" cy="20" r="6" fill="${INK}"/><path d="M-7,30 q7,8 14,0" fill="none" ${line(5)}/>`
}

/**
 * The robot's face: a panel that wraps around its head, with whatever it is feeling on it
 */
const panel = `<rect x="-100" y="-55" width="200" height="110" rx="48" fill="#fffaf0" ${line(8)}/>`

const eyes =
{
    open: (x) => `<ellipse cx="${x}" cy="-10" rx="13" ry="19" fill="${INK}"/><ellipse cx="${x + 4}" cy="-18" rx="5" ry="7" fill="#fff"/>`,
    big: (x) => `<ellipse cx="${x}" cy="-12" rx="17" ry="23" fill="${INK}"/><ellipse cx="${x + 5}" cy="-22" rx="7" ry="9" fill="#fff"/><circle cx="${x - 6}" cy="-2" r="4" fill="#fff"/>`,
    smile: (x) => `<path d="M${x - 15},-8 q15,-20 30,0" fill="none" ${line(8)}/>`,
    shut: (x) => `<path d="M${x - 15},-12 q15,16 30,0" fill="none" ${line(8)}/>`,
    squeeze: (x) => `<path d="M${x - Math.sign(x) * 14},-24 L${x + Math.sign(x) * 12},-10 L${x - Math.sign(x) * 14},4" fill="none" ${line(8)}/>`,
    wet: (x) => `<ellipse cx="${x}" cy="-8" rx="14" ry="18" fill="${INK}"/><ellipse cx="${x + 3}" cy="-16" rx="6" ry="6" fill="#fff"/><path d="M${x - 10},4 q10,8 20,0" fill="none" ${line(5, '#7fd8ff')}/><path d="M${x - Math.sign(x) * 14},-34 L${x + Math.sign(x) * 12},-28" ${line(6)}/>`,
    cross: (x) => `<path d="M${x - 11},-20 l22,20 M${x + 11},-20 l-22,20" ${line(8)}/>`
}
const mouths =
{
    cat: `<path d="M-15,14 q7,12 15,0 q8,12 15,0" fill="none" ${line()}/>`,
    open: `<path d="M-17,14 h34 q0,30 -17,30 q-17,0 -17,-30z" fill="#b3183c" ${line(6)}/><path d="M-9,36 q9,-10 18,0 q-9,8 -18,0z" fill="#ff8fa8"/>`,
    round: `<ellipse cx="0" cy="24" rx="11" ry="13" fill="#b3183c" ${line(6)}/>`,
    chew: `<path d="M-14,22 q7,-8 14,0 q7,8 14,0" fill="none" ${line()}/>`,
    sad: `<path d="M-14,28 q14,-16 28,0" fill="none" ${line()}/>`,
    yell: `<path d="M-26,10 h52 q4,40 -26,40 q-30,0 -26,-40z" fill="#b3183c" ${line(6)}/><path d="M-14,40 q14,-12 28,0 q-14,10 -28,0z" fill="#ff8fa8"/>`
}
const blush = '<path d="M-76,18 l8,12 M-62,16 l8,12 M54,28 l8,-12 M68,30 l8,-12" stroke="#ff3d7f" stroke-width="5" stroke-linecap="round"/>'
const face = (eye, mouth, extra = blush) => `${panel}<g transform="translate(0 -2)">${eyes[eye](- 42)}${eyes[eye](42)}${mouths[mouth]}${extra}</g>`

const faces = {
    happy: face('open', 'cat'),
    blink: face('shut', 'cat'),
    talk: face('open', 'open'),
    joy: face('smile', 'open'),
    chew: face('smile', 'chew'),
    wow: face('big', 'round'),
    sad: face('wet', 'sad', ''),
    sleep: face('shut', 'round'),
    ouch: face('squeeze', 'chew'),
    yell: face('squeeze', 'yell'),
    flat: face('cross', 'sad', '')
}

/**
 * Big one-offs
 */
const egg = `<path d="M0,-150 C78,-150 118,-30 118,40 C118,112 66,146 0,146 C-66,146 -118,112 -118,40 C-118,-30 -78,-150 0,-150Z" fill="${WHITE}" ${line(9)}/>
<path d="M-116,16 L-78,-16 L-40,20 L0,-16 L40,20 L78,-16 L116,16 L118,60 L78,30 L40,66 L0,30 L-40,66 L-78,30 L-117,60Z" fill="${PINK}" ${line()}/>
<circle cx="-34" cy="-74" r="20" fill="${YELLOW}" ${line()}/><circle cx="36" cy="-98" r="13" fill="${BLUE}" ${line(6)}/><circle cx="46" cy="-46" r="9" fill="${RED}" ${line(6)}/>
<circle cx="-52" cy="96" r="13" fill="${BLUE}" ${line(6)}/><circle cx="14" cy="104" r="20" fill="${YELLOW}" ${line()}/><path d="M-72,-60 Q-52,-116 -18,-128" fill="none" stroke="#dcefff" stroke-width="12" stroke-linecap="round"/>`

const stormFaces = {
    grumpy: `<path d="M-70,-34 L-24,-14 M70,-34 L24,-14" ${line(13)}/><ellipse cx="-42" cy="6" rx="12" ry="16" fill="${INK}"/><ellipse cx="42" cy="6" rx="12" ry="16" fill="${INK}"/><path d="M-22,48 q22,-22 44,0" fill="none" ${line(10)}/>`,
    hurt: `<path d="M-58,-18 L-28,2 L-58,20 M58,-18 L28,2 L58,20" fill="none" ${line(11)}/><ellipse cx="0" cy="42" rx="16" ry="18" fill="#b3183c" ${line(8)}/>`,
    glad: `<path d="M-58,4 q16,-24 32,0 M26,4 q16,-24 32,0" fill="none" ${line(11)}/><path d="M-24,26 h48 q0,36 -24,36 q-24,0 -24,-36z" fill="#b3183c" ${line(8)}/><path d="M-92,30 l8,12 M-76,28 l8,12 M72,40 l8,-12 M88,42 l8,-12" ${line(6, '#ff3d7f')}/>`
}

const thought = (food) => `<path d="M-92,-84 H92 Q116,-84 116,-60 V44 Q116,68 92,68 H-18 L-62,104 L-54,68 H-92 Q-116,68 -116,44 V-60 Q-116,-84 -92,-84Z" fill="${WHITE}" ${line()}/><g transform="translate(-42 -8) scale(.82)">${items[food]}</g><g fill="${RED}"><path d="M34,-40 q4,-22 28,-22 q26,2 26,26 q0,16 -16,24 q-6,4 -6,14 h-14 q-2,-18 10,-26 q12,-6 10,-14 q-2,-10 -10,-10 q-10,0 -12,10z"/><circle cx="59" cy="18" r="9"/></g>`

/**
 * Public: an art piece is its box and its markup
 */
export const FOODS = ['berry', 'rice', 'corn', 'egg', 'soda', 'cactus', 'ramen', 'floss']
export const FACES = Object.keys(faces)

const piece = (box, markup) => ({ box, markup })

export const art = {
    item: (name) => piece(ITEM_BOX, items[name]),
    face: (name) => piece(FACE_BOX, faces[name]),
    egg: () => piece(EGG_BOX, egg),
    storm: (mood) => piece(STORM_BOX, stormFaces[mood]),
    thought: (food) => piece(BUBBLE_BOX, thought(food))
}

// Wrap a piece as a standalone SVG document. Width and height are required for
// Safari to draw it into a canvas
export const toSVG = ({ box, markup }, width = box[2], height = box[3], attributes = '') =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}" width="${width}" height="${height}" ${attributes}>${markup}</svg>`

/**
 * Names: the hat is the adjective, the body is the family
 */
const FAMILIES = { berry: 'Berry Bot', rice: 'Rice Bot', corn: 'Corn Bot', egg: 'Eggbot', soda: 'Soda Bot', cactus: 'Cactus Bot', ramen: 'Ramen Bot', floss: 'Candy Bot' }
const HATS = { berry: 'Leafy', rice: 'Plummy', corn: 'Silky', egg: 'Runny', soda: 'Fizzy', cactus: 'Blooming', ramen: 'Noodly', floss: 'Fluffy' }
export const LABELS = { berry: 'strawberry', rice: 'rice ball', corn: 'corn', egg: 'fried egg', soda: 'melon soda', cactus: 'cactus', ramen: 'ramen', floss: 'cotton candy' }

export const nameOf = (body, top) => body === top ? FAMILIES[body] : `${HATS[top]} ${FAMILIES[body]}`
