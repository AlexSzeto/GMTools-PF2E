---
version: 1
id: 'player-display-encounter'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T15:00:00Z'
modified: '2026-12-28T20:11:16.824Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'player-management'
---

# Encounter view on the player display

## Goal

During an encounter the players' screen darkens, puts away the portraits and shows a large, centered turn order. The GM's Player Display panel shows the screen as a 16:9 miniature, laid out like the players' screen, so the GM sees what the players see, encounter included.

## Tasks

### Phase 1 — Players' screen during an encounter

- [x] Complete initial implementation
  - `public/js/app-ui/combat/turn-order.mjs` (`TurnOrder`): the list sits in the middle of the screen as one block whose names stay left-aligned; the current row shows the editor tracker's marker, `<Icon name="chevron-right">` (the `.marker` in `combat/initiative-panel.mjs`), in a fixed column before the names; the names are twice the old size (`4.4` hundredths of the screen height instead of `2.2`). No boxed panel: the overlay gives the contrast. Every size is in `em` off one font size computed from `--screen-h` (default `100vh`), so a smaller frame can draw it in proportion.
  - `public/js/app-ui/player-display/player-screen.mjs` (`PlayerScreen`): a full-screen dark overlay (`[data-overlay]`) above the background fades in with the encounter and out after it. The left and right slots are hidden during the encounter (their image fades out) without changing the display state, and fade back in when it ends. Layer order: background, overlay, turn order, portraits.
  - Tests in `player-screen.test.mjs`: the overlay is active only during an encounter; a portrait shown before or during the encounter is hidden (no `in` layer, `data-path` kept) and fades back in when it ends; the current row holds the marker icon.

### Phase 2 — Editor-side miniature

- [x] Complete initial implementation
  - `public/js/app-ui/player-display/player-display-panel.mjs` (`PlayerDisplayPanel`): the three slot thumbnails become one 16:9 frame (`[data-screen-preview]`) at the panel's full width, laid out like the players' screen and like the old editor's `.images-layout`: the background fills the frame (contained or covering, by the cover switch), and the left and right slots sit centered in each half at the players' screen's portrait size (75%).
  - Each slot (`[data-display-slot]`) stays a drop area and keeps its Select image right-click menu. An empty slot shows a visible dashed outline with the slot's name; a slot with an image keeps a transparent one of the same width; the drop highlight is `dropAreaBorder(theme, true)`.
  - Under the frame, one row per slot (`[data-slot-legend]`) holds the slot name, the image's label (`[data-slot-label]`) and its clear button (aria-label `Clear the <slot>`).
  - During an encounter (`watchTurnOrder`, prop `watchOrder`): the overlay and the players' `TurnOrder` draw in the frame, scaled to it (`--screen-h: 100cqh` on a `container-type: size` frame), under the left and right slots; the left and right images show at 50% opacity, as hidden.
  - Tests in `player-display-panel.test.mjs`: slots and labels as before; the overlay and turn order appear only during an encounter and come before the left and right slots in the frame; portraits get `data-hidden` during it; an empty slot is marked `data-empty`.
- [x] Portraits sized like the players' screen, labels above the images
  - `public/js/app-ui/player-display/player-display-panel.mjs`: each portrait image is sized from the frame exactly as the players' screen sizes it from the screen (at most 75% of a half's width and of the frame's height, `object-fit: contain`, via `--screen-w` / `--screen-h`), so it keeps the same proportions and crop.
  - Each image's label and clear button sit directly above it (`[data-slot-header]`, positioned above the portrait so the image keeps its size; above the frame for the background), the label cut with an ellipsis. The row under the frame goes.
  - Hidden portraits show at 25% opacity (was 50%).
  - Tests in `player-display-panel.test.mjs`: labels are read from each slot's header; the header comes before its slot; the hidden portrait's opacity rule is 0.25.
- [x] Cover by double-click or right-click, no switch
  - `public/js/app-ui/player-display/player-display-panel.mjs`: double-clicking the background slot in the miniature toggles cover (`change({ cover: !cover })`); its right-click menu adds **Cover the screen** (icon `expand-right`) or, while it covers, **Fit the screen** (icon `collapse-right`), after Select image. The **Background covers the screen** `ToggleSwitch` goes.
  - Tests in `player-display-panel.test.mjs`: a double-click on the background slot PUTs `{ cover: true }`, then `{ cover: false }`; the background's right-click menu lists Select image and the cover action named for the current state, and running it PUTs the toggle; the portraits' menus list only Select image; no `#player-display-cover` switch.
- [x] An 8px gap between each portrait and its label
  - `public/js/app-ui/player-display/player-display-panel.mjs`: the left and right headers (`.portrait-frame > .slot-header`) sit `theme.spacing.medium.gap` (8px) above their image (`bottom: calc(100% + 8px)`) instead of touching it.
  - Test in `player-display-panel.test.mjs`: the stylesheet places the portrait header at `calc(100% + 8px)`.
- [x] No background behind the portrait labels
  - `public/js/app-ui/player-display/player-display-panel.mjs`: the left and right headers (`.portrait-frame > .slot-header`) lose their dark strip (background, padding, rounded corners and light text colour), like the background's header.
- [x] No border around a shown background
  - `public/js/app-ui/player-display/player-display-panel.mjs`: a background slot with an image has no border (it was a transparent 2px dashed one, which showed the frame's black as an edge); while an image is dragged over it, the drop outline is an `outline` inset by 2px (`outline-offset: -2px`), so nothing moves. An empty background keeps its dashed outline.
  - Test in `player-display-panel.test.mjs`: the stylesheet gives a shown background `border: none` and the inset outline.
- Update `docs/player-display.md` (The players' screen, Player display column).

## Implementation Details

- **Encounter**: the turn-order stream's `active` flag (`GET /api/combat/turn-order/events`).
- **Hidden, not dismissed**: the player display state (`display.left`, `display.right`) is not changed; only the drawing hides them.
- Reference: the old editor's `src/static/js/dm-modules/images.js` and `.images-layout` in `src/static/css/dm-screen.css` (a 32em × 18em frame, background filling it, left and right as 50% halves with the portrait centered), and `pc-screen.css`'s `.faded` images during initiative.
