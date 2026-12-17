---
version: 1
id: 'brews-in-sound-column'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T02:30:00Z'
modified: '2026-12-17T00:43:26.665Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVV'
metadata:
  feature: 'ambient-brews'
---

# Brews in the Sound Column

## Goal

The Sound column shows the brew playing with Stop and its volume, lists the campaign's brews to play, and lets the GM make a track a brew or music in its details.

## Tasks

### Phase 1 — Brews section and kind in details

- [x] Complete initial implementation
  - `public/js/app-ui/sound/sound-panel.mjs`: Now playing gains a **Brew** line (the brew's label or "No brew", **Stop**) and a **Brew volume** slider beside the music one. Under the music list, a **Brews** heading and a `ResultList` of the ambiences (label, then tags as plain text; "playing" on the one playing), matched by the same text filter (the type filter applies to music only). Clicking a brew plays it on the brew channel. Upload stays one button: a new upload is music, and the details modal can make it a brew.
  - `public/js/app-ui/sound/track-details-modal.mjs`: a **Kind** select (Music, Brew) saved at once on pick; the Type field shows only for music. Play plays on the track's channel.
  - `public/js/app-ui/sound/sound-library.mjs` `saveTrackDetails` sends `kind`; saving a kind change announces a library change so the index and lists reload.
  - Tests in `sound-panel.test.mjs`: the Brews section lists ambiences and filters by text; clicking one plays it on the brew channel and Now playing shows it; Stop stops only the brew; making a music track a brew in its details sends `kind: 'ambience'` and moves its row to Brews.
  - `docs/sound.md`: the Brews section and Kind.
