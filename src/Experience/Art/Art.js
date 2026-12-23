// Every drawing in the game, as SVG. Pure strings: the 3D side rasterizes them into
// textures and the UI drops them straight into the page, so both always match
export const INK = '#17276b'
const WHITE = '#ffffff'
const YELLOW = '#ffd90f'
const PINK = '#ff7fae'
const RED = '#ff4a5e'
const GREEN = '#2fb457'
const BLUE = '#25b4ee'

const line = (width = 7, colour = INK) => `stroke="${colour}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"`

// Boxes are [x, y, width, height] in art units
export const ITEM_BOX = [- 100, - 100, 200, 200]
export const PET_BOX = [- 180, - 200, 360, 360]
export const FACE_BOX = [- 100, - 60, 200, 120]
export const ARM_BOX = [- 80, - 50, 110, 100]
export const FOOT_BOX = [- 50, - 30, 100, 80]
export const EGG_BOX = [- 150, - 180, 300, 360]
export const STORM_BOX = [- 200, - 150, 400, 300]
export const BUBBLE_BOX = [- 130, - 110, 260, 230]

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

    // Set dressing and bits that fly around
    cloud: fluff(WHITE),
    star: star(YELLOW, line()),
    heart: `<path d="M0,52 C-70,6 -58,-50 -24,-48 Q-6,-46 0,-28 Q6,-46 24,-48 C58,-50 70,6 0,52Z" fill="${RED}" ${line()}/>`,
    bubble: `<circle r="46" fill="#dff6ff" ${line()}/><path d="M-24,-8 q4,-18 22,-20" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round"/>`,
    drop: `<path d="M0,-58 C10,-24 42,0 42,24 A42,42 0 0 1 -42,24 C-42,0 -10,-24 0,-58Z" fill="${BLUE}" ${line()}/><path d="M-20,24 q2,16 16,18" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/>`,
    poop: `<path d="M-52,54 q-26,-4 -20,-28 q6,-16 22,-16 q-12,-26 14,-34 q-6,-30 34,-40 q-4,18 12,24 q18,12 6,30 q28,4 22,24 q24,4 20,24 q-4,18 -26,16z" fill="#c98a55" ${line()}/><circle cx="-18" cy="20" r="6" fill="${INK}"/><circle cx="18" cy="20" r="6" fill="${INK}"/><path d="M-7,30 q7,8 14,0" fill="none" ${line(5)}/>`
}

/**
 * The pet, cut into parts so it can move like a paper puppet
 */
const BODY = 'M-90,66 C-104,-6 -78,-104 0,-104 C78,-104 104,-6 90,66 C85,102 48,106 0,106 C-48,106 -85,102 -90,66Z'

const petal = (angle) => `<ellipse cx="0" cy="-16" rx="11" ry="15" fill="${PINK}" ${line(5)} transform="rotate(${angle})"/>`

// body: colour and markings from the meal before last. top: headgear from the last one
const looks = {
    none:
    {
        colour: PINK,
        marks: '',
        top: `<path d="M0,-102 q-6,-34 18,-44 q16,-4 12,12 q-4,12 -16,6" fill="none" ${line(8)}/>`
    },
    berry:
    {
        colour: '#ff4d6d',
        marks: seeds([[- 58, - 44], [0, - 62], [58, - 44], [- 66, 56], [66, 56], [- 28, 72], [28, 72], [0, 90]]),
        top: `<path d="M0,-104 q4,-30 22,-36" fill="none" ${line(10)}/><path d="M0,-86 L-74,-74 Q-60,-100 -34,-108 Q-52,-126 -66,-124 Q-30,-140 0,-114 Q30,-140 66,-124 Q52,-126 34,-108 Q60,-100 74,-74Z" fill="${GREEN}" ${line()}/>`
    },
    rice:
    {
        colour: WHITE,
        marks: `<path d="M-44,105 V58 H44 V105Z" fill="${INK}"/>`,
        top: `<circle cx="0" cy="-108" r="24" fill="${RED}" ${line()}/><path d="M-10,-114 q4,-8 12,-6" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M-34,-78 l-10,8 M34,-78 l10,8 M0,-70 v10" ${line(6)}/>`
    },
    corn:
    {
        colour: YELLOW,
        marks: '<path d="M-88,-20 H88 M-94,50 H94 M-60,-84 V-34 M60,-84 V-34 M-34,64 V104 M34,64 V104" stroke="#f0a800" stroke-width="6" fill="none"/>',
        husk: `<path d="M-96,104 Q-146,40 -104,-30 Q-62,44 -46,106Z M96,104 Q146,40 104,-30 Q62,44 46,106Z" fill="${GREEN}" ${line()}/>`,
        top: `<path d="M-18,-100 q-12,-34 -32,-30 M0,-104 v-42 M18,-100 q12,-34 32,-30" fill="none" ${line(8)}/><path d="M-6,-92 Q-60,-84 -62,-122 Q-22,-124 -6,-92Z M6,-92 Q60,-84 62,-122 Q22,-124 6,-92Z" fill="${GREEN}" ${line()}/>`
    },
    egg:
    {
        colour: WHITE,
        marks: `<circle cx="0" cy="74" r="24" fill="#ffb400" ${line(6)}/><path d="M-10,66 q4,-8 12,-6" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>`,
        top: `<path d="M-78,-48 q8,-62 78,-60 q72,0 80,62 q-22,24 -40,4 q-20,-14 -38,6 q-22,18 -40,-4 q-18,-14 -40,-8z" fill="#ffc400" ${line()}/><path d="M-48,-72 q12,-18 32,-20" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/>`
    },
    soda:
    {
        colour: '#4fdd9a',
        marks: '<circle cx="-60" cy="58" r="7" fill="#fff"/><circle cx="58" cy="66" r="9" fill="#fff"/><circle cx="20" cy="82" r="6" fill="#fff"/><circle cx="-26" cy="78" r="5" fill="#fff"/>',
        top: `<path d="M30,-90 L58,-166 h26" fill="none" ${line(16)}/><path d="M30,-90 L58,-166 h26" fill="none" stroke="#fff" stroke-width="6"/><path d="M-64,-72 q-4,-54 58,-54 q60,2 60,56z" fill="#fffbe0" ${line()}/><circle cx="-14" cy="-134" r="17" fill="${RED}" ${line(6)}/>`
    },
    cactus:
    {
        colour: '#46c46a',
        marks: `<path d="M-56,-52 l-10,-8 M56,-52 l10,-8 M0,-66 v-12 M-62,58 l-12,6 M62,58 l12,6 M0,72 v12 M-30,78 l-6,10 M30,78 l6,10" ${line(5)}/>`,
        top: `<g transform="translate(26 -104) scale(1.25)">${[0, 72, 144, 216, 288].map(petal).join('')}<circle r="8" fill="${YELLOW}" ${line(5)}/></g>`
    },
    ramen:
    {
        colour: '#ff6a4d',
        marks: `<path d="M-91,54 Q0,72 91,54 L88,80 Q0,96 -88,80Z" fill="#fff" ${line(5)}/><path d="M-66,66 v10 h14 v-8 h14 v12 M-14,72 v12 h14 v-10 h14 v10 M38,70 v12 h14 v-12 h14 v8" fill="none" ${line(5, RED)}/>`,
        top: `<path d="M-2,-96 L74,-168 M18,-92 L92,-152" ${line(8)}/><path d="M-82,-58 q-8,-34 22,-38 q6,-30 40,-24 q28,-20 48,6 q34,-4 34,28 q22,10 16,30 q-14,14 -28,0 q-14,14 -28,2 q-16,14 -30,0 q-16,14 -30,0 q-16,12 -44,-4z" fill="#ffe08a" ${line()}/><path d="M-50,-74 q14,-18 30,0 M4,-84 q14,-16 30,0" fill="none" ${line(5, '#e0a63a')}/><circle cx="-14" cy="-108" r="17" fill="#fff" ${line(6)}/><path d="M-20,-108 a6,6 0 1 1 6,6" fill="none" ${line(5, PINK)}/>`
    },
    floss:
    {
        colour: '#bfeaff',
        marks: `<path d="M-84,40 q30,22 60,4 M30,84 q26,2 48,-22 M-52,82 q18,10 34,2" fill="none" ${line(6, '#ffb8d8')}/>`,
        top: `<path d="M-86,-56 q-28,-42 14,-56 q8,-46 56,-34 q42,-30 66,12 q48,4 36,48 q4,28 -28,30 z" fill="#ffb8d8" ${line()}/><path d="M-50,-92 q12,-18 28,-6 M8,-112 q18,-10 28,8 M30,-72 q14,8 26,-6" fill="none" ${line(6, PINK)}/>`
    }
}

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
const face = (eye, mouth, extra = blush) => eyes[eye](- 42) + eyes[eye](42) + mouths[mouth] + extra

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

const shine = '<path d="M-66,-34 Q-56,-78 -24,-86" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".75"/>'
const bodyArt = (look) => `<path d="${BODY}" fill="${looks[look].colour}" ${line()}/>${shine}${looks[look].marks}${looks[look].husk ?? ''}`

// Drawn pointing left from the shoulder, and hanging from the hip
const armArt = (look) => `<path d="M14,-15 Q-28,-26 -48,-16 Q-64,0 -48,17 Q-28,25 14,16Z" fill="${looks[look].colour}" ${line()}/>`
const footArt = (look) => `<path d="M-23,-14 q-6,46 23,46 q29,0 23,-46z" fill="${looks[look].colour}" ${line()}/>`

/**
 * Big one-offs
 */
const egg = `<path d="M0,-150 C78,-150 118,-30 118,40 C118,112 66,146 0,146 C-66,146 -118,112 -118,40 C-118,-30 -78,-150 0,-150Z" fill="${WHITE}" ${line(9)}/>
<path d="M-116,16 L-78,-16 L-40,20 L0,-16 L40,20 L78,-16 L116,16 L118,60 L78,30 L40,66 L0,30 L-40,66 L-78,30 L-117,60Z" fill="${PINK}" ${line()}/>
<circle cx="-34" cy="-74" r="20" fill="${YELLOW}" ${line()}/><circle cx="36" cy="-98" r="13" fill="${BLUE}" ${line(6)}/><circle cx="46" cy="-46" r="9" fill="${RED}" ${line(6)}/>
<circle cx="-52" cy="96" r="13" fill="${BLUE}" ${line(6)}/><circle cx="14" cy="104" r="20" fill="${YELLOW}" ${line()}/><path d="M-72,-60 Q-52,-116 -18,-128" fill="none" stroke="#dcefff" stroke-width="12" stroke-linecap="round"/>`

const stormBody = (fill) => `<path d="M-140,70 q-46,-60 18,-92 q4,-74 92,-66 q64,-44 112,20 q74,-4 74,64 q40,44 -8,78 q-8,8 -26,8 h-232 q-22,0 -30,-12z" fill="${fill}" ${line(9)}/>`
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
    body: (look) => piece(PET_BOX, bodyArt(look)),
    top: (look) => piece(PET_BOX, looks[look].top),
    arm: (look) => piece(ARM_BOX, armArt(look)),
    foot: (look) => piece(FOOT_BOX, footArt(look)),
    face: (name) => piece(FACE_BOX, faces[name]),
    egg: () => piece(EGG_BOX, egg),
    storm: (mood) => piece(STORM_BOX, stormBody(mood === 'glad' ? WHITE : '#8f96c8') + stormFaces[mood]),
    thought: (food) => piece(BUBBLE_BOX, thought(food)),

    // The whole pet in one drawing, for the album
    portrait: (body, top, mood = 'happy') => piece(PET_BOX, `<g transform="translate(0 10)"><g transform="translate(-38 104)">${footArt(body)}</g><g transform="translate(38 104)">${footArt(body)}</g><g transform="translate(-80 18) rotate(-24)">${armArt(body)}</g><g transform="translate(80 18) scale(-1 1) rotate(-24)">${armArt(body)}</g>${bodyArt(body)}${looks[top].top}${faces[mood]}</g>`),
    silhouette: () => piece(PET_BOX, `<g transform="translate(0 10)"><path d="${BODY}" fill="#b4c4da"/></g>`)
}

// Wrap a piece as a standalone SVG document. Width and height are required for
// Safari to draw it into a canvas
export const toSVG = ({ box, markup }, width = box[2], height = box[3], attributes = '') =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}" width="${width}" height="${height}" ${attributes}>${markup}</svg>`

/**
 * Names: the headgear is the adjective, the body is the family
 */
const FAMILIES = { berry: 'Berrippo', rice: 'Ricenuppo', corn: 'Cornuppo', egg: 'Eggnuppo', soda: 'Fizznuppo', cactus: 'Prickuppo', ramen: 'Ramenuppo', floss: 'Flossuppo' }
const HATS = { berry: 'Leafy', rice: 'Plummy', corn: 'Silky', egg: 'Runny', soda: 'Fizzy', cactus: 'Blooming', ramen: 'Noodly', floss: 'Fluffy' }
export const LABELS = { berry: 'strawberry', rice: 'rice ball', corn: 'corn', egg: 'fried egg', soda: 'melon soda', cactus: 'cactus', ramen: 'ramen', floss: 'cotton candy' }

export const nameOf = (body, top) =>
{
    if(body === 'none')
    {
        return 'Nuppo'
    }
    return body === top ? FAMILIES[body] : `${HATS[top]} ${FAMILIES[body]}`
}
