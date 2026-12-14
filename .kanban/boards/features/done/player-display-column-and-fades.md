---
version: 1
id: 'player-display-column-and-fades'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T09:00:00Z'
modified: '2026-12-14T09:45:00Z'
completedAt: '2026-12-14T09:45:00Z'
labels: ['ticket']
attachments: []
order: 'a5'
metadata:
  feature: 'player-display'
---

# Player Display Column and Fade-In

## Goal

Alex's review of Release 2 (2026-12-14):

- Images on the players' screen faded out but never faded in. custom-ui `TransitionViewer` shows a new element at once and only fades the old one, so portraits and the background both appeared with no fade.
- The Player display panel opens the way documents do, as a workspace column, not a floating panel.

## Tasks

- [x] Replace `TransitionViewer` in `player-screen.mjs` with fading layers: a new image fades in on top while the old one fades out, the first image included; clearing fades out; faded layers are removed after 500 ms
- [x] Register a `player-display` column view with a fixed title and a top-menu entry that opens it beside the documents; drop the floating panel
- [x] The column body fills the column width
- [x] Tests for the fades and the column, docs (player-display, server, architecture, client navigation rule)
