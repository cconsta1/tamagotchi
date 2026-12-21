# Neo Pet Lab: a 3D Tamagotchi

A tiny robot pet on a floating pastel island, built with [three.js](https://threejs.org) for the Three.js Journey Challenge #016. Tap the egg to hatch it. Then feed it, play with it, keep it clean, put it to bed, and watch it grow from baby to kid to adult.

## Run it

```bash
npm install
npm run dev      # dev server
npm run build    # static site in dist/
npm run preview  # serve the build locally
npm test         # pet simulation tests (node:test)
```

The build uses relative paths (`base: './'`), so you can host `dist/` from any folder, GitHub Pages included.

## How to play

1. **Hatch:** tap the capsule egg three times. Each tap shakes it harder and cracks one more stretch of its seam, and the third one pops it open. **Deploy egg** does the same taps for you.
2. **Look after four stats.** They drain over time. A low stat turns red on the LCD, and the robot beeps three times when one first runs low (then stays quiet for a while).
   - **Fuel:** feed it.
   - **Joy:** play with it, or pet it.
   - **Shine:** wipe away the smoking spent cells it drops after each meal (and now and then).
   - **Charge:** let it sleep on the charging pad.
3. **Grow it:** a well-cared-for robot grows up over time.
4. **Don't neglect it:** if Fuel or Charge sits at zero for too long, it powers down and you'll need to reboot.

Your pet is saved in the browser. When you come back, the time you were away counts, at a much slower rate. It will be hungrier but never dead.

### Controls

| Action | Pointer / touch | Keyboard |
| --- | --- | --- |
| Feed | Feed button, or drag the snack onto the robot | `1` |
| Play (Bolt Catch) | Play button | `2` |
| Clean | Clean button, or tap a single mess | `3` |
| Sleep / wake | Sleep button | `4` |
| Pet it | Tap the robot (not too often, or it gets annoyed) | |
| Next action, confirm, back | `A`, `B` and `C` keys under the dock | |
| Mute | Speaker button, or `C` when nothing is selected | `M` |
| Orbit the camera | Drag the background, scroll or pinch to zoom | |

### Bolt Catch

**Play** starts a 20 second mini-game. The camera swings to the front, and the robot runs along a lane following your pointer, or the arrow keys or `A`/`D`.

- Catch falling bolts for points. Catches in a row build a combo multiplier, up to x4.
- Dodge rusty gears. A gear costs points and your combo, and stuns the robot for a moment.
- A bolt that hits the grass breaks your combo.

The robot earns Joy based on your score, but each round costs some Fuel and Charge. Your best score is saved. `Esc` quits a round. A robot that is asleep or low on Charge won't play.

## Debug panel

Add `#debug` to the URL, for example `http://localhost:5173/#debug`. The panel has these folders:

- **Game:** stat sliders, care and age, a time-scale speed-up, plus hatch, evolve, spawn mess, kill and reset-save buttons.
- **Bolt Catch:** every tuning value, plus start round, end round and reset best.
- **Pet:** play any animation clip.
- **Egg:** tap and auto-open buttons, plus a scale slider (egg height as a multiple of the baby robot's measured height).
- **Camera:** dolly, shake and a reduced-motion toggle.
- **Sound:** master volume and a button to audition every effect.
- **Renderer:** tone mapping, exposure, post-processing and bloom.
- **Environment:** key light position, shadow bias and the day/night blend.
- **Particles:** a button to fire every preset.

## How the code is organised

It follows Bruno Simon's structure for bigger projects, from Three.js Journey:

- A single `Experience` class owns everything.
- Every other class gets what it needs through `new Experience()`.
- Classes talk through events.

```
src/
  script.js                 creates the Experience
  Experience/
    Experience.js           singleton: sizes, time, scene, camera, renderer, world, ui, destroy()
    Config.js               every tunable number and colour
    sources.js              models and optional sound files
    Camera.js, Renderer.js
    Utils/                  EventEmitter, Sizes, Time, Resources, Debug, Storage, Pointer, Sound
    UI/UI.js                the only class that touches the DOM
    World/
      World.js              builds the world once resources are loaded
      Game.js               state machine: egg, hatching, alive, minigame, dead
      Environment.js, Island.js, Egg.js, Outline.js
      Pet/Pet.js            the robot: animations, face, head look, walking
      Pet/PetState.js       the simulation, pure JS and unit tested
      Items/Food.js, Items/Mess.js
      Effects/Particles.js
      MiniGame/BoltCatch.js
```

Every sound is a chiptune effect synthesized with Web Audio (square and triangle oscillators, a little noise, a limiter on the master). To use a recorded sound instead, set a `path` on a slot in `sources.js` that has the same name.

## Credits

- **Robot:** [RobotExpressive](https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf/RobotExpressive) by [Tomás Laulhé](https://www.patreon.com/quaternius), modified by [Don McCurdy](https://donmccurdy.com/), CC0.
- **Libraries:** [three.js](https://threejs.org), [GSAP](https://gsap.com), [lil-gui](https://lil-gui.georgealways.com), [Vite](https://vite.dev).
- **Fonts:** [Space Grotesk](https://fonts.google.com/specimen/Space+Grotesk) and [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) from Google Fonts.

## License

MIT. See [LICENSE](LICENSE). The third-party models keep their own licenses, listed above.
