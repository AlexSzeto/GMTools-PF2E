---
version: 1
id: 'light-colour-brighten-taper'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2027-01-02T02:26:34Z'
modified: '2027-01-02T02:26:34Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a0'
metadata:
  feature: 'map-editor-hotfix'
---

# Lightness Boost Tapers on Light Colours

## Goal

A colour that is already light keeps its colour when it is brightened: the 20-point HSL lightness boost shrinks towards white instead of pushing a light colour to near white. Mid and dark colours are brightened exactly as now.

Alex, 2027-01-02: "the current brightness adjustment seems to strip saturation more acutely on colors that are already closer to white. Is it possible adjust the curve of how brightness affects colors so that colors that started closer to white gets affected less? An example of this would be the color rgb(218, 198, 164) which turned completely white, or almost completely white, with the lightness boost applied." Of the two curves offered (a taper, or a taper that also keeps the colour's strength), Alex took the taper ("recommendation A").

## Tasks

### Phase 1 — Taper the boost near white (and the darkening near black)

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/color-palette.mjs`: new exported `lightnessStep(l, amount)`, the HSL lightness after a step of `amount` (−1 to 1) from `l` (0 to 1): a positive amount is scaled by `min(1, 2 × (1 − l))` and a negative one by `min(1, 2 × l)`, the result clamped to 0–1. `brighten(hex, points)` uses `lightnessStep(l, points / 100)` for its new lightness (hue and saturation kept, as now).
  - `public/js/app-ui/map-editor/map-view.mjs`: `shadeLightness(rgb, amount)` uses `lightnessStep` for its target lightness; the fragment shader in `createTileMaterial` does the same (`shadeToL` from `shadeBy` scaled by `min(1, 2(1 − L))` when positive, `min(1, 2L)` when negative). `heightShadeAmount` is unchanged.
  - Everything drawn through `brighten` follows: Floors tiles (`drawnColor`) and painted squares on Floors (`paintedColor` in `tile-paint.mjs`); and through the shader, height-shaded tiles and props on the map, in Export Image and in Define Edges.
  - Tests: `color-palette.test.mjs` — `lightnessStep` gives the full step at and below mid lightness (0.3 + 0.2 = 0.5; 0.5 + 0.2 = 0.7), half at 0.75 (0.85), none at white, the mirrored taper for a negative step (0.25 − 0.2 = 0.15; 0.75 − 0.2 = 0.55), clamped; `brighten('#dac6a4')` (rgb 218, 198, 164) stays visibly tan (its lightness about 0.85, not 0.95) while `#ff0000` still gives `#ff6666` and `#000000` `#333333`; `#f0f0f0` no longer goes to white. `height-shade.test.mjs` — `shadeLightness` still matches `brighten` for the same colours (including a light one), a light colour is lifted less than a mid one, a dark colour darkened less than a mid one, and the fragment shader carries the taper.
  - Docs: `docs/map-editor.md` where the Floors brightening and the height shading are described.
  - Browser check result (3293, own test tiles and map, deleted after): a Floors slab in #dac6a4 drew (231, 220, 199) top down, against (247, 243, 237) before; a Stairs tile in the same colour ran from (231, 219, 198) on its low step to (224, 209, 182) on its high one, tan throughout. No console errors.
  - Browser check on 3293 with a test Floors tile in #dac6a4 and a test Stairs tile in a light colour (my own, deleted after): the Floors tile draws tan, not near white; the stairs' low steps lighter without going white.

## Implementation Details

- **Why light colours went white:** HSL saturation is relative to the most colour possible at a lightness, and near white very little is; keeping saturation while adding 20 points takes rgb(218, 198, 164) (lightness 0.75, channels 54 levels apart) to about 11 levels apart at 0.95, rgb(247, 243, 237).
- **The taper:** full strength up to mid lightness, so mid and dark colours are exactly as before, then in proportion to the room left, zero at white; the two meet smoothly at 0.5. The example becomes about rgb(233, 221, 200). The height shader's darkening above wall height mirrors it near black, as offered to Alex.
- Researched 2027-01-02 at `9517ad9`: `brighten` is called only by `drawnColor` (`color-palette.mjs`) and `paintedColor` (`tile-paint.mjs`).
