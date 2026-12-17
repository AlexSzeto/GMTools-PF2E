# UI Adjustments

Completed 2026-12-16 · branch `ui-adjustments` (PR #19)

## Goal

Three rounds of review feedback on the editor, applied one change at a time. Favorites moved into campaign sessions and replaced folders as the way to organise documents. The Images panel became the template for picking panels. Sound became an Audio library panel plus a three-channel Mixer. Generate Image became Generate Media. Documents gained audio links, drag and drop for images and tracks, and name and type editing in both the edit form and Edit details. The Player display's regions take dropped and picked images.

## What shipped

### Round 1 — the UI restructure plan

- **Story** — Campaign Sessions: favorites were kept per campaign session in `data.json`, and any document, image or track could be a favorite.
- **Story** — Misc UI Adjustments: favorite documents sorted first, Favorite became an icon button, and every "Label" input was renamed "Name".
- **Story** — Images Panel Template: one filter line, results under it, Upload and Generate in a menu, favorites first; the same panel became the Insert image picker; image properties gained Name, Category and Delete.
- **Story** — Music Preview: a square preview the size of an image thumbnail, with type and category, play, loop and a scrubber.
- **Story** — Sound Panel Adjustments: the Sound panel only managed the library, laid out like the Images panel.
- **Story** — Mixer Panel: live controls moved to a Mixer, each channel picking its track in a Select Audio modal.
- **Story** — Generate Media: Generate Image was renamed; Type and Category sat side by side; music results showed a music preview.

### Round 2 — "System Changes"

- **Story** — Audio Rename and Preview Look: Sound was renamed Audio; previews gained a full-width scrubber and type/category backgrounds from config (`audio.previewBackgrounds`, `GET /api/audio/appearance`).
- **Story** — Media Panel Menu Row and Audio Sort: the panel menus got their own top row, and audio sorted by favorites, type, category, then name.
- **Story** — Mixer Channels: three numbered channels that play any track, Unload, Stop All Playback, and Play in Channel N on music links.
- **Story** — Generate Media Additional Options: a workflow's extra inputs went under a collapsed Additional Options panel.
- **Story** — Media Prompt Section: image and audio properties showed the generating prompt with a copy button.
- **Story** — Document Edit Details: Ctrl+Enter finished editing, the Preview action was dropped, and Edit details opened a modal.

### Round 3 — media changes, and follow-ups

- **Story** — Document Types Without Folders: New document lost its folder; document types became free-text autocompletes of the known types; Name and Type were editable in both the whole-document edit form and Edit details; "Open beside" became "Open".
- **Story** — Media Names Above Previews: names moved above the previews, left-aligned on one line with an ellipsis; the collapsible chevron became one size smaller.
- **Story** — Audio Links in Documents: `[Label](audio:path)` links showed as full-width music previews with the channel actions, and Insert audio was added.
- **Story** — Audio Drag and Drop: tracks dragged onto Mixer channels and into documents; image and audio drags carried their markdown into the editor.
- **Story** — Document Links Open Beside Their Document: a document link opened as a full-height column right after its document.
- **Story** — Document Media Drag and Player Display Drops: inline document images and audio links became draggable; Player display regions took image drops and gained a Select image action.
- **Polish** — Column Minimum Width 275px: columns could no longer be narrower than 275px.

## Notable decisions

### Organisation

- **Sessions hold favorites**: `data.json` `sessions: [{ id, name, favorites }]`, with the current session id in `gm-data.json`. A favorite is a path string (`<doc path>`, `images/<file>`, `audio/<file>`), so one list holds all three kinds. There is exactly one session for now; managing sessions comes later.
- **No folders**: a new document is always `docs/<slug>.md`. `POST /api/campaign/documents` validates its body against `new-document.schema.json` and refuses any other field, `folder` included. Existing subfolder documents were left where they are. Type is the organising field (`knownTypes` merges the suggested types with those in use).

### Media panels

- **The Images panel is the template** for any panel that lists one kind of resource: filter, results, Upload/Generate menu, favorites first, and `onPick` for picker modals (Insert image, Insert audio, Select Audio, Select Image).
- **Type and Category**: for images, Category is the subtype. For audio, Type is the kind (music or ambience) and Category is the music type; ambience has no category.
- **Deleting a record keeps the file**, so the item stays in the grid under a name made from its file name.

### Audio

- **The Mixer replaced the Sound column's live controls and the Duck switch**: three channels, each able to play any track. A document link still plays on Channel 2 for an ambience and Channel 1 otherwise (`channelFor`).
- **Audio links use a link scheme**: `workspace/link-schemes.mjs` is copied unchanged from Release 5 (where `card:` links use it), along with its renderer hunk, so the two branches merge cleanly. A plain link to an audio file stays an inline music link.
- **Kept generated tracks**: `TrackDetailsModal`'s `onClose` hands back the track with its edited details, so a track generated for an editor goes in as an audio link, like an image does.

### Drag and drop

- **Drags carry markdown as `text/plain`** (`![Name](path)` or `[Label](audio:path)`), so the browser's native textarea drop puts media into the markdown editor without custom handling. Custom types (`application/x-gmtools-image`, `application/x-gmtools-audio`) drive every other drop zone.
- **A press on a preview's controls (scrubber, play, heart) turns off the tile's `draggable`** until the next press, so seeking never starts a drag.
- **Drag props use lower-case event names** (`ondragover`, `ondrop`, `ondragstart`), because Preact binds camel-case names to the wrong event in happy-dom.
- Dropping a document's own image or audio link back onto it adds a copy rather than moving it.

### Layout

- **Document links open after their document**: `openColumn(target, { after })` inserts a full-height resource column right after the named column and ignores empty bottom rows. `viewTarget` and `WorkspaceLink` pass `after` through.
- **custom-ui changes stayed additive**: `CollapsiblePanel` gained `size` and a chevron that is `type="button"` and one size down, and `AutocompleteInput` gained `id`.

## Deferred / descoped

- **Player Display Adjustments** was a placeholder card that recorded no work of its own. The Player display changes shipped under Document Media Drag and Player Display Drops.
- **Managing sessions** (create, switch, rename) is for a later release.
- **Insert audio's Generate path**: like Insert image, the picker has no menu, so nothing yet opens Generate Media from it, though a kept track would go in at the cursor.
