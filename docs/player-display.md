# Player display

The player display is the screen the players look at: a TV, a projector or a second window. It shows a background image and a portrait on the left and on the right, as the old tool did.

## The players' screen

Open `/player` on the server (on the GM's machine the Player Display column's **Open** button opens it in its own window; on another device, open `http://<server>:3290/player`).

- **Background:** fills the screen area, contained with a small margin, or covering the whole screen when cover is on.
- **Page:** behind the images the screen is the old tools' tiled parchment (`/images/theme/parchment-background.jpg`), whatever theme the browser uses, with the "Waiting for the GM" text in brown.
- **Left and right:** each half of the screen holds a portrait at 75% of the half's size, with rounded corners, over the background.
- **Changes:** a new image fades in over 500 ms while the old one fades out under it, in the background and both portrait slots, including the first image after a page load. Clearing a slot fades its image out. Each image is its own layer (`data-fade="in"` or `"out"`, CSS keyframe animations), removed once it has faded out.
- **Encounter:** while an encounter runs, a dark overlay (`[data-overlay]`, 70% black) fades in over the background and the left and right portraits fade out. They are only hidden: the display keeps them, an image sent to a portrait slot during the encounter waits, and both fade back in when it ends.
- **Turn order:** during an encounter the turn order sits in the middle of the screen, over the overlay: each PC by name, each run of NPCs as one "NPCs" line, the names left-aligned in one centered block at 4.4% of the screen height. The current line is bold, with the Initiative panel's turn marker (`chevron-right`) before it. It fades in when combat starts and out when it ends. Its sizes are all in `em` off one font size taken from `--screen-h` (default `100vh`), so the Player Display panel's miniature draws it in proportion. It follows `GET /api/combat/turn-order/events`, which carries no HP, notes or uses; see [combat.md](combat.md).
- **Double-click** toggles full screen. The pointer hides after three seconds without moving.
- With nothing to show and no combat it reads "Waiting for the GM" ("Connecting…" before the first state arrives).

The page follows `GET /api/player-display/events` and the browser reconnects by itself when the stream drops, so the screen catches up after a server restart.

## Sending images

Every image link, inline image and Images column thumbnail (and the image in its details modal) has three image actions, in its right-click menu: **Show as Background**, **Show on the Left** and **Show on the Right**. Each changes one slot and adds a notification to the footer log.

An image can also be dragged onto a slot in the Player display column: an Images panel thumbnail or an inline image in a document's formatted view (both carry `application/x-gmtools-image`, `images/image-drag.mjs`). The slot shows the shared dashed drop outline (`dropAreaBorder`) while the image is over it, and shows the image when it is dropped.

## Player display column

**Table › Visuals** in the top menu opens the **Visuals** panel (it was called Player display) as a floating panel over the columns (target `{ kind: 'player-display', path: 'player-display' }`); its Dock button puts it in the columns, where it sizes, moves and closes like any other column. Either way it is restored with the layout. Its title is **Player Display**. It holds:

- **Open** (opens `/player` in its own window) and **Clear All**, in the action row at the top right (`PanelActions`).
- A 16:9 miniature of the players' screen (`[data-screen-preview]`) at the panel's full width, laid out like it (and like the old editor's image frame): the frame sits on the same tiled parchment as the players' screen, in every theme, with the tile scaled to the frame as it would sit on a 1920px-wide screen (`PARCHMENT_PREVIEW_SIZE`), and empty-slot hints in the screen's brown. The background image is drawn over the parchment and fills the frame (contained, or covering it when cover is on), and the left and right slots sit centered in each half. Each portrait is sized from the frame exactly as the players' screen sizes it from the screen (at most 75% of a half's width and of the height, contained, through `--screen-w` and `--screen-h`), so it keeps the same proportions. An empty slot shows a visible dashed outline; a portrait with an image keeps a transparent outline of the same width, and a shown background has no border at all (its drop outline is drawn 2px inside it), so it fills the frame edge to edge.
- During an encounter the miniature shows the overlay and the players' turn order, scaled to the frame (the frame is a size container and sets `--screen-h: 100cqh`), under the left and right slots, whose images show at 25% opacity because the players' screen hides them.
- Above each image, its label from the library (the file name only for an image the library does not list; the slot's name when it is empty), cut with an ellipsis, and its clear button (`[data-slot-header]`): 2px (`theme.spacing.tiny.gap`) above its image: above the frame for the background, in its own column with the frame rather than the panel's 8px gap, and above each portrait, outside the layout so the portrait keeps its size.
- Each slot is a drop area for images (see Sending images). Right-clicking a slot lists **Select Image**, which opens the **Select Image** modal (`image-picker`, registered in `player-display/index.mjs`: the Images panel in pick mode, titled with the slot); picking an image shows it in that slot (`sendToDisplay`).
- **Cover:** double-clicking the background in the miniature switches between covering the screen and fitting inside it. The background's right-click menu offers the same, after Select image: **Cover the Screen** (`expand-right`) or, while it covers, **Fit the Screen** (`collapse-right`). There is no cover switch.

Changes made in another window or tab show at once.

## Code

| File                       | What it holds                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------ |
| `display-api.mjs`          | `fetchDisplay`, `updateDisplay`, `watchDisplay` (an `EventSource`)                               |
| `player-screen.mjs`        | The players' screen; `nextLayers` keeps each slot's fading layers; draws `combat/turn-order.mjs` |
| `player-display-panel.mjs` | The GM's Player display column body                                                              |
| `index.mjs`                | `playerDisplayFor`: registers the column, its menu entry and the send-to-display actions         |

The state lives in GM data's `display`; see [server.md](server.md#player-display).
