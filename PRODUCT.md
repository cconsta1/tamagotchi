<!-- impeccable:product-schema 1 -->
# Sticker Bot

Lines marked (inferred) come from the code and the chat, and the owner has not confirmed them.

## Platform

web

## Users

People who open a link and want something charming within ten seconds, on a phone, an iPad or a laptop. Many grew up with Tamagotchi, Nintendo games and sticker books (inferred). Sessions are short and often one-handed (inferred).

## Product Purpose

A 3D robot pet you look after with stickers. You peel things off a sheet and slap them on the world. The robot turns into what it eats, and its sound words are solid letters you can grab and throw. It has to be obvious at a glance that this is real 3D, made with three.js. It should be memorable enough that people show it to somebody else.

## Positioning

Other virtual pets are run with buttons. Here the sticker is the control: feeding, washing, bedtime and the mini-game all use the same peel, carry and slap.

## Operating Context

- Runs in the browser as a static site, with no account and no server.
- Touch comes first. Mouse and keyboard can do everything too.
- The save lives in localStorage on that device.

## Capabilities and Constraints

- three.js, GSAP and lil-gui are the only runtime dependencies.
- The robot is the RobotExpressive model (CC0). Everything else is made in code, and all sound is synthesized.
- Nothing is copied from Tamagotchi or Nintendo.

## Brand Commitments

- The robot from the first version of the project stays the star.
- English only: every word, name and sound.
- The name Sticker Bot (inferred).

## Product Principles

1. If it looks like a sticker, it peels.
2. Every action makes a word, a sound and a squash.
3. Nothing is lost for good. A neglected pet comes unstuck, and you press it back on.
4. The pet is the biggest thing on screen.

## Accessibility

- Every sticker is also a labelled button for keyboards and screen readers.
- Text meets WCAG AA contrast, and buttons are at least 44px.
- Reduced motion turns off camera shake, camera sway, drifting scenery and interface animation.
- No state is shown by colour alone: a low need also peels away and flaps.
