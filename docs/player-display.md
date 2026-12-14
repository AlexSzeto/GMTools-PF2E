# Player display

The player display is the screen the players look at: a TV, a projector or a second window. It shows a background image and a portrait on the left and on the right, as the old tool did.

## The players' screen

Open `/player` on the server (on the GM's machine the Player display panel's **Open player display** button opens it in its own window; on another device, open `http://<server>:3290/player`).

- **Background:** fills the screen area, contained with a small margin, or covering the whole screen when cover is on.
- **Left and right:** each half of the screen holds a portrait at 75% of the half's size, with rounded corners, over the background.
- **Changes:** each slot crossfades from its old image to the new one in 500 ms, and fades out when it is cleared.
- **Double-click** toggles full screen. The pointer hides after three seconds without moving.
- With nothing to show it reads "Waiting for the GM" ("Connecting…" before the first state arrives).

The page follows `GET /api/player-display/events` and the browser reconnects by itself when the stream drops, so the screen catches up after a server restart.

## Sending images

Every image link, inline image, full-sized preview and Images panel entry has three image actions: **Show as background**, **Show on the left** and **Show on the right**. Each changes one slot and adds a notification to the footer log.

## Player display panel

**Player display** in the top menu opens a floating panel with:

- A **live** pill while it follows the event stream (**connecting** otherwise).
- A thumbnail per slot (Background, Left, Right) with a clear button.
- **Background covers the screen**, the cover switch.
- **Open player display** and **Clear all**.

Changes made in another window or tab show at once.

## Code

| File                       | What it holds                                                           |
| -------------------------- | ----------------------------------------------------------------------- |
| `display-api.mjs`          | `fetchDisplay`, `updateDisplay`, `watchDisplay` (an `EventSource`)      |
| `player-screen.mjs`        | The players' screen, one `TransitionViewer` per slot                    |
| `player-display-panel.mjs` | The GM panel                                                            |
| `index.mjs`                | `playerDisplayFor`: registers the panel and the send-to-display actions |

The state lives in GM data's `display`; see [server.md](server.md#player-display).
