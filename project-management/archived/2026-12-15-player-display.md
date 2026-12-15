# Player Display

Completed 2026-12-15 · branch `player-display` (PR #9, merged 2026-12-14; archived on `image-generation`)

## Goal

A player-facing screen at `/player` shows what the GM sends it: a background image and a portrait on the left and on the right, with crossfades, and a cover toggle. The server keeps the display's state in GM data and pushes each change to open screens, replacing the old app's cookie polling.

## What shipped

- **Story** — Player Display State: display state in GM data, validated updates, pushed to every open screen and GM panel.
- **Story** — Player Screen: `/player`, full screen, background plus left and right portraits, each crossfading.
- **Story** — Player Display Panel: what the players see, per-slot clear, cover switch and a button that opens the screen.
- **Story** — Send Images to the Player Display: image links, previews and library entries send to background, left or right.
- **Ticket** — Player Display Column and Fade-In: the panel became a column; slots fade with their own layers.
- **Ticket** — Player Display Column Cleanup: labels instead of file names, action row at the top right, no live pill.
- **Ticket** — Name Generation Within the Time Limit: 5 names and a 5-minute limit, for the Raspberry Pi review server.
- **Ticket** — Name Results, Editor Clipboard, Title Scroll and Checkboxes: tidier name results, Cut/Copy/Paste/Select all in the editor menu, title click scrolls a column into view, working GFM checkboxes.
- **Ticket** — Name Results Polish, Selection as Description, Checkbox Labels: follow-up polish from the next review round.

## Notable decisions

- **Layout** follows the old app: the background fills the screen (contained, or covering with cover on); left and right halves each hold a portrait at 75% size.
- **Sync** is Server-Sent Events (`GET /api/player-display/events`): state on connect and after every change, with a heartbeat comment. No new dependency.
- **Storage** is GM data `display: { background, left, right, cover }`, so the screen comes back after a restart.
- Slots fade with their own keyframed layers, because `TransitionViewer` never faded the first image in.
- Sending to the display is right-click only, since the full-sized preview lost its buttons in review.
- On another device the players open `http://<server>:3290/player`.

## Deferred / descoped

Nothing deferred.
