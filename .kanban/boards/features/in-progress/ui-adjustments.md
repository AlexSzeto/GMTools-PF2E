---
version: 1
id: 'ui-adjustments'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-16T04:07:30Z'
modified: '2026-12-16T04:07:30Z'
completedAt: null
labels: ['feature']
attachments: []
order: 'g0'
---

# UI Adjustments

## Goal

A round of small, ad-hoc UI adjustments, given one at a time and tweaked as we go, mostly to the Player display and the Sound panel.

## Stories

- [x] `audio-drag-drop.md` — Audio Drag and Drop
- [x] `audio-links.md` — Audio Links in Documents
- [x] `audio-rename-and-preview.md` — Audio Rename and Preview Look
- [x] `campaign-sessions.md` — Campaign Sessions
- [x] `column-min-width.md` — Column Minimum Width 275px
- [x] `document-edit-details.md` — Document Edit Details
- [x] `document-link-placement.md` — Document Links Open Beside Their Document
- [x] `document-media-drag.md` — Document Media Drag and Player Display Drops
- [x] `document-types-no-folders.md` — Document Types Without Folders
- [x] `generate-media-options.md` — Generate Media Additional Options
- [x] `generate-media.md` — Generate Media
- [x] `images-panel-template.md` — Images Panel Template
- [x] `media-names-above.md` — Media Names Above Previews
- [x] `media-panel-menus.md` — Media Panel Menu Row and Audio Sort
- [x] `media-prompt-section.md` — Media Prompt Section
- [x] `misc-ui-adjustments.md` — Misc UI Adjustments
- [x] `mixer-channels.md` — Mixer Channels
- [x] `mixer-panel.md` — Mixer Panel
- [x] `music-preview.md` — Music Preview
- [x] `player-display-adjustments.md` — Player Display Adjustments
- [x] `sound-panel-adjustments.md` — Sound Panel Adjustments

## Tickets

## Notes

- Round 3 (campaign document `feedback/changes-round-3-for-media-12-16-2026-3-15pm.md`): document-types-no-folders, media-names-above, audio-links, audio-drag-drop, document-link-placement. `link-schemes.mjs` is copied from Release 5 unchanged so the two branches merge cleanly.
- Round 2 (Alex's campaign document "System Changes", 12-16-2026): six stories, audio-rename-and-preview, media-panel-menus, mixer-channels, generate-media-options, media-prompt-section and document-edit-details.
- Changes arrive one by one from Alex; each lands as a checkbox under the matching story before the code changes.
- Three catch-all stories hold the work: Sound panel, Player display, and Misc for any other UI change.
