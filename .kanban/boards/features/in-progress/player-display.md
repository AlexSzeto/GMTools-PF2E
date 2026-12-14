---
version: 1
id: 'player-display'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T10:00:00Z'
modified: '2026-12-14T10:00:00Z'
completedAt: null
labels: ['feature']
attachments: []
order: 'b0'
---

# Player Display

## Goal

A player-facing screen at `/player` shows what the GM sends it: a background image and a portrait on the left and on the right, with crossfades, and a cover toggle that fills the screen with the background. The server keeps the display's state in GM data and pushes every change to open player screens, replacing the old app's cookie polling.

## Stories

- [x] `display-state.md` — Player Display State
- [x] `player-page.md` — Player Screen
- [x] `display-panel.md` — Player Display Panel
- [x] `send-to-display.md` — Send Images to the Player Display

## Tickets

- [x] `player-display-column-and-fades.md` — Player Display Column and Fade-In
- [x] `player-display-cleanup.md` — Player Display Column Cleanup
- [x] `name-timeout.md` — Name Generation Within the Time Limit
- [x] `name-results-clipboard-checkboxes.md` — Name Results, Editor Clipboard, Title Scroll and Checkboxes
- [x] `review-round-3-names-and-checkboxes.md` — Name Results Polish, Selection as Description, Checkbox Labels

## Notes

- Release 2, feature 6 of the release plan. Alex asked to build the whole release without stopping for decisions (2026-12-14), so each open question below was settled with the recommended option.
- **Layout:** the old app's: the background fills the screen area (contained, or covering the screen when cover is on), with a left and a right half that each hold a portrait at 75% of its size with rounded corners. Each slot crossfades when its image changes.
- **Sync:** Server-Sent Events (`GET /api/player-display/events`), built into browsers and Express, so no new npm dependency. The state is sent on connect and after every change, with a heartbeat comment to keep proxies from closing the stream.
- **Storage:** GM data `display: { background, left, right, cover }`, image paths under the campaign's `images/` folder. The display comes back as it was after a restart, the same as the layout.
- **Reaching the player screen:** the Player display column's "Open player display" button opens `/player` in a new window; on another device, the GM opens `http://<server>:3290/player`.
