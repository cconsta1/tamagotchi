---
name: Peta Peta
description: A flat, thick-inked sticker world you peel and slap
colors:
  ink: "#17276b"
  white: "#ffffff"
  yellow: "#ffd90f"
  blue: "#25b4ee"
  pink: "#ff7fae"
  red: "#ff4a5e"
  cover: "#d92c45"
  grass: "#5fd06b"
  sheet: "#eaf2fb"
  print: "#cfdef0"
typography:
  display:
    fontFamily: "Cherry Bomb One, Arial Rounded MT Bold, system-ui, sans-serif"
    fontSize: "32px"
    fontWeight: 400
    lineHeight: 1
  body:
    fontFamily: "M PLUS Rounded 1c, Arial Rounded MT Bold, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.4
rounded:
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

# Design System: Peta Peta

## Overview

Everything is a die-cut sticker: flat fill, thick ink line, white border, small shadow. The world is two sheets of dotted paper behind a hill. The interface is made of the same stickers, so there is no separate layer of panels.

## Colors

Yellow and blue paper carry the page, and ink draws every line and all the text. Red, pink and grass belong to characters and objects. Night and storm swap the two paper colours and tint the stickers (`Config.palette.scenes`).

`cover` is the red to use under white lettering, because `red` is too light for it. CSS variables in `style.css` mirror `Config.js`: change both together.

## Typography

- **Cherry Bomb One** for buttons, titles and scores. Never for sentences.
- **M PLUS Rounded 1c**, 700 and 800, for everything you read. 12px is the floor.
- **Dela Gothic One** only as solid sound words. Its outlines live in `Art/glyphs.js`.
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

Two heights only: stuck down (tight shadow) and in the hand (far shadow, slightly bigger, one edge curling). No blur, no glass.

## Shapes

Ink lines are 7 to 9 art units and white borders 9. Stickers never sit perfectly straight: each has a turn of a few degrees.

## Components

- **Need badge:** a round sticker whose corner folds back as the need drops. Under 25 it flaps over a red print.
- **Sticker slot:** leaves a printed silhouette when empty and prints a new sticker after 1.4 seconds.
- **Caption:** one short sentence on an ink strip, near the top. It never blocks the pet.
- **Album cell:** a coloured page with the pet, or a silhouette over its two-snack recipe.
- **Result card:** sits where the sheet was, so the pet stays in view.

## Do's and Don'ts

- Do make new things peelable, and give each one a sound word.
- Do keep words behind the pet, except in a storm.
- Don't add panels, cards inside cards, gradients on text or emoji icons.
- Don't draw rays from a central disc. It reads as the Rising Sun flag.
- Don't use pastels on cream. That was the old look.
