---
version: 1
id: 'sound-column'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T00:55:00Z'
modified: '2026-12-17T00:43:27.778Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'music'
---

# Sound Column

## Goal

A Sound column, opened from the top menu, shows what is playing with Stop, its volume and the Duck switch, and lists the music library to play, filter, upload to and edit, the way the Images column handles images.

## Tasks

### Phase 1 — Now playing and the library list

- [x] Complete initial implementation
  - New `public/js/app-ui/sound/sound-library.mjs`: `fetchSoundLibrary()`, `saveTrackDetails(path, details)`, `uploadTrack(file, details)`, `filterTracks(tracks, { text, type })` (every word in label, path and tags; type `''` for all), `announceSoundLibraryChange()` with a `soundLibraryChanges` store, `MUSIC_TYPE_LABELS`.
  - New `public/js/app-ui/sound/sound-panel.mjs` `SoundPanel`: a **Now playing** block (the track's label or "Nothing playing", a **Stop** button, a music volume `Slider`, a **Duck to 20%** `ToggleSwitch`); then a filter row (text `Input`, type `Select` with All and each music type); then the music tracks in a `ResultList` (label, then type and tags as plain text); choosing a row plays it, and the playing one is marked "playing" in plain text. Errors use `ErrorPanel`.
  - `public/js/app-ui/sound/index.mjs`: `registerColumnView('sound', SoundColumn, { title: 'Sound' })`, a top menu entry **Sound** (icon `music`, added to `ICON_MAP` if missing) that opens or focuses the column beside the documents (`openSoundColumn(state)`), as `openImagesColumn` does.
  - Tests in `public/js/app-ui/sound/sound-panel.test.mjs`: the menu entry opens one Sound column; the list shows the library and filters by text and type; choosing a track plays it and Now playing shows it; Stop stops; the Duck switch and the volume slider reach the player.

### Phase 2 — Upload and details

- [x] Complete initial implementation
  - `SoundPanel`: an **Upload** button in the column's action row (`PanelActions`) opens the file picker for audio; the chosen file uploads at once (label from the file name, type guessed) and opens its details modal.
  - New `TrackDetailsModal` in `public/js/app-ui/sound/track-details-modal.mjs` (custom-ui `Modal`): label, type (a `Select` with None) and tags (comma-separated), saved the way `ImageDetailsModal` saves (on blur, on pick, on close; a caption says Saving… then Saved., errors in `ErrorPanel`). It has a **Play** button.
  - Right-clicking a track row lists **Play** and **Edit details**; the `music` link action **Edit details** opens the Sound column with that track's details modal.
  - Tests: upload sends the file and opens the details of the new track; editing the label saves it and the row updates; Edit details from a music link opens the modal on that track.
  - `docs/sound.md`: the Sound column; `docs/workspace.md`'s column list names the Sound column.

### Phase 3 — Spawn floating (after PR #12 lands)

- [x] Complete initial implementation
  - Waits for `split-rows` (PR #12) to merge into `main`; rebase `music` onto it first. Do not build floating support here: use what PR #12 provides.
  - Opening the Sound panel (the top menu entry, `openSoundColumn`, and the `music` link action **Edit details**) spawns it floating, the way PR #12 spawns the other special panels (images, player display), with its fixed size, float button and dock button. Docking drops it into the first free slot like any other panel.
  - Update the Phase 1 and Phase 2 tests that open the Sound column to expect a floating panel, and add one: docking the floating Sound panel puts it in the layout and it keeps playing.
  - `docs/sound.md` and `docs/workspace.md`: the Sound panel spawns floating.

## Implementation Details

- The Sound column is the "music management panel" of the release plan; Alex chose a column for it (2026-12-16) so the controls stay visible. Brews get their own section in `ambient-brews`.
- No pills: type and tags are plain text, "playing" is plain text.
