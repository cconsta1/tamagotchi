---
name: Sticker Bot
description: A glossy 3D toy planet, and a robot you dress with puffy stickers
colors:
  ink: "#17276b"
  white: "#ffffff"
  yellow: "#ffd90f"
  yellow-light: "#ffe968"
  blue: "#25b4ee"
  pink: "#ff7fae"
  red: "#ff4a5e"
  cover: "#d92c45"
  cover-dark: "#a81c34"
  sheet: "#eaf2fb"
  print: "#cfdef0"
  fold: "#dbe6f3"
typography:
  tiny:
    fontSize: "12px"
  small:
    fontSize: "14px"
  body:
    fontFamily: "M PLUS Rounded 1c, Arial Rounded MT Bold, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.4
  lead:
    fontSize: "18px"
  button:
    fontFamily: "Cherry Bomb One, Arial Rounded MT Bold, system-ui, sans-serif"
    fontSize: "20px"
  title:
    fontSize: "24px"
  display:
    fontFamily: "Cherry Bomb One, Arial Rounded MT Bold, system-ui, sans-serif"
    fontSize: "32px"
    fontWeight: 400
    lineHeight: 1
  score:
    fontSize: "48px"
  score-large:
    fontSize: "64px"
rounded:
  chip: "8px"
  cell: "12px"
  control: "16px"
  sheet: "26px"
components:
  button:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    typography: "{typography.display}"
    rounded: "{rounded.control}"
    padding: "6px 22px"
    height: "48px"
  button-main:
    backgroundColor: "{colors.yellow}"
    textColor: "{colors.ink}"
  caption:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    padding: "7px 16px"
---

# Design System: Sticker Bot

## Overview

A small planet made of moulded plastic, lit by one warm sun. The robot, trees, clouds, hats and sound words are solid. Stickers are puffy vinyl with an ink drawing and a white die-cut border. The interface borrows the sticker look, so it belongs to the same toy.

## Colors

Blue sky, green planet, yellow and pink hills. Ink draws every line and all the text. Night and storm change the sky, the ground and the lights together (`Config.palette.scenes`). Each snack gives the robot a main colour and a trim colour (`Config.robot.looks`).

`cover` is the red to use under white lettering, because `red` is too light for it. CSS variables in `style.css` mirror `Config.js`: change both together.

## Typography

- **Cherry Bomb One** for buttons, titles, scores, the logo and the solid sound words. Never for sentences.
- **M PLUS Rounded 1c**, 700 and 800, for everything you read. 12px is the floor.
- English only. Sound words are short, loud and in capitals.
- Numbers that change use tabular figures.

## Layout

CSS lays out three boxes: needs, play area and sheet. `UI.js` measures them and the 3D follows.

| Screen | Sheet |
| --- | --- |
| Phone upright | 4 by 3, bottom |
| Tablet upright | 6 by 2, bottom |
| Laptop, tablet on its side | 12 by 1, bottom |
| Phone on its side | 3 by 4, right |

In a storm the sheet slides away and the view pulls back.

## Elevation & Depth

Depth is real: perspective, one shadow-casting sun, soft studio reflections. The camera sways a little with the mouse and follows a drag on the sky, so things slide past each other. The sheet and anything in your hand are drawn in front, and never sway.

## Shapes

Round and thick, with soft bevels. Nothing in the world is a flat card except the sticker sheet. Ink lines on stickers are 6 to 9 art units and white borders 9. Stickers never sit perfectly straight.

## Components

- **Robot:** the animated model, a drawn face on a cream panel, the snack it is made of on its chest, and a 3D hat.
- **Need badge:** a round sticker whose corner folds back as the need drops. Under 25 it flaps over a red print.
- **Sticker slot:** leaves a printed silhouette when empty and prints a new sticker after 1.4 seconds.
- **Caption:** one short sentence on an ink strip, near the top. It never blocks the pet.
- **How to play:** the album's dialog, narrower, with one real sticker beside each short instruction. It opens from **?**, or from the album on narrow phones.
- **Album cell:** a coloured page with a photo of the robot, or a silhouette over its two-snack recipe.
- **Result card:** sits where the sheet was, so the pet stays in view.

## Do's and Don'ts

- Do make new objects solid, lit and able to cast a shadow.
- Do give every action a sound word.
- Do keep words behind the pet, except in a storm.
- Don't flatten the world into 2D art, or use a flat camera.
- Don't add panels, cards inside cards, gradients on text or emoji icons.
- Don't use pastels on cream. That was the old look.
