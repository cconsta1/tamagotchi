# Peta Peta

A sticker pet that lives in your browser. Peel things off the sheet, slap them on, and watch the pet turn into whatever it eats. Built with [three.js](https://threejs.org) for the Three.js Journey Challenge #016. It works on phones, tablets and computers.

## Run it

```bash
npm install
npm run dev      # dev server
npm run build    # static site in dist/
npm run preview  # serve the build locally
npm test         # pet simulation tests (node:test)
```

To play on a phone or tablet, join the same Wi-Fi and open the **Network** address that `npm run dev` prints.

The build uses relative paths (`base: './'`), so you can host `dist/` from any folder, GitHub Pages included.

## How to play

1. **Peel the egg.** Drag a corner, or tap it three times.
2. **Feed it.** Peel a snack and slap it on the pet, or tap the snack. The newest snack becomes its hat, and the one before it becomes its body. That makes 64 forms to collect in the album. If it is dreaming of a snack, that snack is worth more.
3. **Watch the four badges.** Each one peels off as its need runs low.
   - **Tummy:** snacks. Stick one anywhere, and the pet will jump for it.
   - **Fun:** pet it, lift it up, or throw the ball or a sound word at it.
   - **Clean:** rub it with the soap, and peel any mess off the grass.
   - **Rest:** stick the moon in the sky. Peel it off to wake the pet.
4. **Grab the sound words.** Every noise the pet makes is a solid word you can pick up and throw.
5. **Look after it.** A well-kept pet grows from baby to kid to adult. A neglected one comes unstuck: rub it to press it back on. It keeps its age and its album.

Your pet is saved in the browser. Time away counts at a much slower rate, and it never comes unstuck while you are gone.

### Storm

Use the storm cloud to start a 35 second round. The pet shouts, and you flick the words up at the cloud until it cheers up. Hits in a row multiply the score, up to x4. Rain washes away words you leave lying around.

### Controls

| Action | Touch or mouse | Keyboard |
| --- | --- | --- |
| Use a sticker | Drag it, or tap it | `Tab` to it, then `Enter` |
| Pet it | Tap the pet, but not too often | |
| Lift it | Drag the pet | |
| Throw a word or the ball | Flick it | `Space` lobs a word in a storm |
| Ask what a need wants | Tap its badge | `Tab`, then `Enter` |
| Album | Red book | `A` |
| Mute | Speaker | `M` |
| Stop a storm | Stop | `Esc` |

## Debug panel

Add `#debug` to the URL, for example `http://localhost:5173/#debug`. **Game** has the needs, a time-scale slider, and buttons to hatch, grow, unstick, make a mess, start a storm, fill the album and start over. **Sound** plays every effect and word. **Renderer** shows draw calls and memory.

## How the code is organised

It follows Bruno Simon's structure for bigger projects, from Three.js Journey:

- A single `Experience` class owns everything.
- Every other class gets what it needs through `new Experience()`.
- Classes talk through events.

```
src/
  index.html, style.css, script.js
  Experience/
    Experience.js           singleton: sizes, time, scene, camera, renderer, world, ui, destroy()
    Config.js               every tunable number and colour
    sources.js              the stickers to print, and optional sound files
    Camera.js, Renderer.js  orthographic and flat: no lights, no post-processing
    Art/Art.js              every drawing, as SVG
    Art/glyphs.js           outlines of the lettering
    Utils/                  EventEmitter, Sizes, Time, Resources, Rasterizer, Debug, Storage, Pointer, Sound
    UI/UI.js                the only class that touches the page. It measures the CSS layout for the 3D side
    World/
      World.js              builds the world once the stickers are printed
      Game.js               the rules: egg, alive, storm, dead
      Stage.js              paper sky, hill, and fitting them to the screen
      Sticker.js            one sticker: curl shader, peel, carry, slap
      Hand.js               what the finger is holding
      Sheet.js              the twelve stickers
      Words.js              sound words and the ball, with their physics
      Egg.js
      Pet/Pet.js            the paper puppet
      Pet/PetState.js       the simulation, pure JS and unit tested
      Items/Props.js        clouds, moon, waiting snacks, friends, thought bubble
      Items/Mess.js
      MiniGame/Storm.js
      Effects/Particles.js
```

The art is drawn in code and turned into textures when the page loads. Every sound is synthesized with Web Audio, including the voice, which is a buzz shaped by two mouth resonances. To use a recording for an effect, set a `path` on the slot with the same name in `sources.js`.

`PRODUCT.md` and `DESIGN.md` describe what the game is for and how it should look.

## Credits

- **Fonts:** [Cherry Bomb One](https://fonts.google.com/specimen/Cherry+Bomb+One), [Dela Gothic One](https://fonts.google.com/specimen/Dela+Gothic+One) and [M PLUS Rounded 1c](https://fonts.google.com/specimen/M+PLUS+Rounded+1c), all under the SIL Open Font License. `Art/glyphs.js` holds outlines taken from the first two.
- **Libraries:** [three.js](https://threejs.org), [GSAP](https://gsap.com), [lil-gui](https://lil-gui.georgealways.com), [Vite](https://vite.dev).

## License

MIT. See [LICENSE](LICENSE). The fonts keep their own license, listed above.
