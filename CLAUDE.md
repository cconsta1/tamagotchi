# CLAUDE.md

A three.js virtual pet: a robot that hatches from a gift box, with a care loop and a Bolt Catch mini-game. It follows Bruno Simon's "Code structuring for bigger projects" architecture. See `readme.md` for gameplay and the file layout.

## Commands

- `npm run dev`: Vite dev server. The root is `src/` and static assets live in `static/`.
- `npm run build`: builds `dist/`, which is gitignored. It must pass with no warnings.
- `npm test`: runs `node --test "tests/**/*.test.js"`. The tests cover `PetState` only.
- `#debug` on the URL turns on lil-gui.

## Architecture rules

- **Shared objects:** every class gets them through `this.experience = new Experience()` (a singleton). Don't pass shared objects through constructors.
- **Globals:** `window.experience` is the only one. Don't add others.
- **The DOM:** only `UI/UI.js` touches it. 3D and game classes never touch the DOM.
  - UI → game: UI triggers `'action'` (and `'steer'`), and `Game` listens.
  - Game → UI: `Game` triggers events such as `stateChange`, `statsChange`, `message`, `miniGame*` and `muteChange`, and UI listens.
  - When you add a feature, add an event. Don't reach into the DOM.
- **Timing:** never use `setTimeout` or `setInterval` for gameplay. Everything runs off `Time`'s tick.
  - GSAP is driven by our clock: `Experience` removes `gsap.updateRoot` from GSAP's ticker and calls it in `update()`.
  - Use `gsap.delayedCall` for delays. Keep the returned call and kill it on reset or destroy.
- **Seconds:** world classes get `delta` in seconds (`time.delta * 0.001`). `Time` caps `delta`, and `time.hidden` pauses the simulation.
- **Debug:** create debug folders only inside `if(this.debug.active)`.
- **Teardown:**
  - `Experience.destroy()` must leave nothing behind: no geometries, textures, materials, listeners or GSAP tweens.
  - Anything created per round or per action (for example `BoltCatch`) disposes its own geometries, materials and listeners in `destroy()`.
  - Use namespaced events (`on('name.owner')`) so `off('name.owner')` removes exactly yours.
- **PetState:** `World/Pet/PetState.js` is pure JS with config injected. It must not import `Experience` or three, so it stays testable in Node.
- **Per-frame code:** `update()` methods must not allocate.
  - Reuse vectors and objects stored on the instance.
  - Avoid spreads, `map`/`filter` and closures in hot paths.
- **Assets:** never invent asset URLs or downloads.
  - Build things procedurally, or leave a named slot with `path: null` in `sources.js`.
  - Sounds are synthesized in `Utils/Sound.js`. A file with the same name in `sources.js` overrides the synth.
- **Dependencies:** three, vite, gsap and lil-gui only. Ask before adding anything else. Import three's extras from `three/addons/...`.
- **Config:** tunable numbers and colours belong in `Config.js`, not inline.
- **Saves:** the save is versioned localStorage under `neo-pet-lab`. If you change its shape incompatibly, bump `storage.version`.

## Code style

- ES modules and classes.
- 4-space indent, single quotes, no semicolons.
- Allman braces: the opening brace goes on its own line for classes, methods, `if`, `for` and functions. Object literals are the exception.
- The constructor calls small `setX()` methods.
- Put a short comment above each block, saying why rather than what.
- Use camelCase event names, because the EventEmitter strips other characters.

## Workflow

- Work on a branch, phase by phase.
- Before each commit:
  - `npm run build` passes.
  - `npm test` passes.
  - The dev server shows zero console errors or warnings.
- Never add `Co-Authored-By` trailers to commits.
- Credits go in `readme.md`. The gift box model is CC BY 4.0 and needs attribution.
