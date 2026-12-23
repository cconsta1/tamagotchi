# Sticker Bot

**A 3D robot pet that becomes whatever it eats.** Peel a sticker, slap it on, and a strawberry turns your robot red with a leafy hat. There are 64 robots to find.

### [▶ Play it now in your browser](https://tamagotchi-lake.vercel.app)

Free, nothing to install, and made for phones, tablets and computers.

[![Peeling the egg open, then slapping a strawberry and a cotton candy sticker on the robot, which changes colour and hat](docs/play.gif)](https://tamagotchi-lake.vercel.app)

- **Stickers you can really peel.** They curl under your finger and land with a slap.
- **Sounds you can throw.** SLAP!, BOING and RAWR pop out as solid 3D words. Grab one and bounce it off the robot.
- **A storm to cheer up.** Flick the robot's shouts at a grumpy cloud until it smiles.
- **Made in code.** Apart from the robot model, every sticker, hill, hat and sound is generated when the page loads, with [three.js](https://threejs.org) and Web Audio.

| Fill the album | Beat the storm | Put it to bed |
| --- | --- | --- |
| ![The album, with a photo of every robot found so far](docs/album.jpg) | ![The robot shouting solid words at a grumpy storm cloud](docs/storm.jpg) | ![The robot asleep at night under a moon sticker](docs/night.jpg) |

## How to play

**Your goal:** keep the robot happy, and collect all 64 robots.

### Start here

1. **Hatch it.** Drag a corner of the egg to peel it open, or tap it three times.
2. **Feed it.** Drag a snack from the sticker sheet onto the robot, or just tap the snack.
3. **Feed it something else.** The newest snack becomes its hat, and the one before becomes its body. Every mix of two snacks is a different robot, and each new one goes in your album.

The same guide is in the game: tap **?**, or open the album on a small phone.

### Look after it

The four round stickers at the top are its needs. Each one peels off as it runs low. Tap one to see what helps.

| Need | What to do |
| --- | --- |
| **Tummy** | Give it a snack. If it is dreaming of one, that snack is worth more. |
| **Fun** | Throw the ball or a sound word at it, tap it to pet it, or pick it up. |
| **Clean** | Rub it with the soap, and peel any mess off the grass. |
| **Rest** | Stick the moon in the sky. Peel the moon off to wake it. |

A well-kept robot grows from baby to kid to adult. A neglected one comes unstuck and falls over: rub it to press it back on. It keeps its age and its album, so you can't lose.

### Beat the storm

1. Drag the storm cloud off the sheet, or tap it. You have 35 seconds.
2. The robot shouts words. Grab them and flick them up at the cloud.
3. Hits in a row multiply your score, up to x4. Don't leave words lying around, because the rain washes them away.

### Controls

| Action | Touch or mouse | Keyboard |
| --- | --- | --- |
| Use a sticker | Drag it, or tap it | `Tab` to it, then `Enter` |
| Pet the robot | Tap it, but not too often | |
| Pick up the robot | Drag it | |
| Throw a word or the ball | Flick it | `Space` lobs a word in a storm |
| Look around the planet | Drag the sky | |
| See what a need wants | Tap its round sticker | `Tab` to it, then `Enter` |
| How to play | **?** button | `H` |
| Album | Red book | `A` |
| Sound on or off | Speaker | `M` |
| Stop a storm | Stop | `Esc` |

**No sound?** Check the speaker button at the top, then your volume. On phones and tablets, sound starts when you tap **Tap to start**, and it also plays in Silent Mode.

Your robot is saved in your browser. Its needs drop much more slowly while you are away, and it never comes unstuck while you are gone.

## Run it yourself

You need [Node.js](https://nodejs.org).

```bash
npm install
npm run dev      # dev server
npm run build    # static site in dist/
npm run preview  # serve the build locally
npm test         # pet simulation tests (node:test)
```

To play on a phone or tablet, join the same Wi-Fi and open the **Network** address that `npm run dev` prints.

The build uses relative paths (`base: './'`), so you can host `dist/` from any folder, GitHub Pages included.

## Debug panel

Add `#debug` to the URL, for example `http://localhost:5173/#debug`. **Game** has the needs, a time-scale slider, and buttons to hatch, grow, unstick, make a mess, start a storm, fill the album and start over. **Sound** plays every effect and word. **Renderer** shows memory use.

## How the code is organised

Built for the Three.js Journey Challenge #016. It follows Bruno Simon's structure for bigger projects, from Three.js Journey:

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
    Camera.js               perspective, with a lens that keeps the play plane lined up with the page
    Renderer.js             lights, shadows and reflections. Draws the world, then the sheet and the hand
    Art/Art.js              every sticker, as SVG
    Art/puff.js             inflates a drawing into a puffy 3D sticker
    Art/glyphs.js           outlines of the lettering
    Utils/                  EventEmitter, Sizes, Time, Resources, Rasterizer, Debug, Storage, Pointer, Sound
    UI/UI.js                the only class that touches the page. It measures the CSS layout for the 3D side
    World/
      World.js              builds the world once everything is loaded
      Game.js               the rules: egg, alive, storm, dead
      Stage.js              the planet, sky and lights, and fitting them to the screen
      Sticker.js            one sticker: curl shader, peel, carry, slap
      Hand.js               what the finger is holding
      Sheet.js              the card with twelve stickers
      Words.js              solid sound words and the ball, with their physics
      shapes.js             plastic material, stars, hearts, drops, clouds
      Egg.js
      Robot/Robot.js        the animated model: colours, hat, chest sticker, face
      Robot/RobotKit.js     what all robots share
      Robot/hats.js         one 3D hat per snack
      Robot/Portraits.js    photographs robots for the album
      Pet/Pet.js            the pet's movement, moods and gestures
      Pet/PetState.js       the simulation, pure JS and unit tested
      Pet/Friends.js        the small robots on the hill
      Items/Props.js        the moon, waiting snacks, thought bubble
      Items/Clouds.js
      Items/Mess.js
      MiniGame/Storm.js
      Effects/Particles.js
```

Apart from the robot model, everything is made in code when the page loads. Every sound is synthesized with Web Audio, including the voice, which is a buzz shaped by two mouth resonances. To use a recording for an effect, set a `path` on the slot with the same name in `sources.js`.

## Credits

- **Robot:** [RobotExpressive](https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf/RobotExpressive) by [Tomás Laulhé](https://www.patreon.com/quaternius), modified by [Don McCurdy](https://donmccurdy.com/), CC0. Its eyes are hidden here and replaced with a drawn face.
- **Fonts:** [Cherry Bomb One](https://fonts.google.com/specimen/Cherry+Bomb+One) and [M PLUS Rounded 1c](https://fonts.google.com/specimen/M+PLUS+Rounded+1c), both under the SIL Open Font License. `Art/glyphs.js` holds outlines taken from the first.
- **Libraries:** [three.js](https://threejs.org), [GSAP](https://gsap.com), [lil-gui](https://lil-gui.georgealways.com), [Vite](https://vite.dev).

## License

MIT. See [LICENSE](LICENSE). The robot model and the fonts keep their own licenses, listed above.
