---
version: 1
id: 'music'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T00:55:00Z'
modified: '2026-12-16T00:55:00Z'
completedAt: null
labels: ['feature']
attachments: []
order: 'e0'
---

# Music

## Goal

The GM plays music during a session from DM Tools. A link to a track in a document plays it, one switch drops every sound to 20% while people talk, and a Sound column holds the music library: what is playing, the volume, filtering by type and tags, uploading new tracks and editing their details. The Generation column can also make music of a chosen type with AnyTale and keep it in the library.

## Stories

- [ ] `music-generation.md` — Music Generation
- [ ] `music-playback.md` — Music Playback
- [ ] `sound-column.md` — Sound Column
- [ ] `sound-library.md` — Sound Library

## Tickets

## Notes

- **Release 4 (Sound), feature 1 of 2.** From Alex's release plan, as relayed on 2026-12-16: "music: music links in documents, playback with audio ducking (one toggle drops all sound to 20%), a floating music management panel that also uploads audio with tags, and music types added to generation." Feature 2, `ambient-brews`, stacks on this branch.
- **Decided with Alex (2026-12-16):**
  - **Storage:** the old shape. Files in the campaign's `audio/` folder; details in `data.json`'s existing `bgms` list (music) with `label`, `path`, plus `type` and `tags`. `ambiences` is left for `ambient-brews`. The sample campaign's tracks work at once.
  - **Music types are subtypes, like image subtypes:** each track has one, the library filters by it, and generation offers them.
  - **Controls live in a Sound panel** (target `{ kind: 'sound', path: 'audio' }`), not a modal: the "management panel" of the plan. Details editing is a modal, as the Images column's is.
  - **The Sound panel spawns floating (2026-12-16).** Alex is bringing floating panels back in `split-rows` (PR #12): fixed size, a float button in the header, a dock button that drops the panel into the first free slot, and every special panel (images, player display and the like) spawns floating again. Alex agreed the Sound panel joins them. Until PR #12 lands it is built as an ordinary registered column view; `sound-column`'s phase 3 switches it to spawn floating through PR #12's support, after `music` is rebased onto `main`. The layout and floating code itself stays with the split-rows work.
  - **Sound plays in the GM's browser only**, as in the old app (`dm-screen.js`); the player screen stays silent.
- **Running at the same time:** a cloud session is building `split-rows` from `main`, which changes the workspace layout code (`public/js/app-ui/workspace/columns.mjs` and nearby). Sound stays inside its own views and modals, registered through `registerColumnView`, and leaves the layout code alone so the two merge cleanly.
- **UI rules for DM Tools apply:** no pills; drop areas use the shared dashed outline. Dialogs are modals; the Sound panel itself floats like the other special panels (above).
- **The review server is shared** with the split-rows session: ask Alex before switching `/mnt/ai/GMTools-PF2E` to this branch.
