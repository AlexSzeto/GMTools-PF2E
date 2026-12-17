---
version: 1
id: 'release-3-review-round'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-15T03:16:00Z'
modified: '2026-12-17T00:43:27.696Z'
completedAt: null
labels: ['ticket']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'image-generation'
---

# Release 3 Review Round

## Goal

Alex's first review of Release 3 on the live server (2026-12-15): fixes to the writing helpers and Release 2 features, two lasting UI rules, and a reworked Image Generation column.

## Tasks

### Phase 1 — Fixes and rules

- [x] Complete initial implementation
  - Copy description in the name helper is `type="button"`, so it no longer submits the form and starts a generate
  - The editor's helper menu keeps focus in the editor (`showContextMenu({ keepFocus })`), so the selected text stays highlighted while the menu is open
  - A divider between the name helpers and Insert image
  - Rule (Alex): every new floating panel is a modal. Insert image, Link to document and Link names are modals; the document image panel is gone
  - Rule (Alex): no pills anywhere in the GM Tools editor. Status is plain text; tags are plain text or their field. Both rules are in `.claude/rules/client.md`
  - `app-ui/result-list.mjs`: clickable results drawn like a document's clickable paragraphs, five rows tall with internal scroll, used by Link to document
  - Link names moves from the helper menu to the document's action row and works on the whole document; Link, Link all and Skip at the right, each with an icon, Link all disabled (not hidden) with one place

### Phase 2 — Image Generation column

- [x] Complete initial implementation
  - Form: no subtype (asked after Keep), workflows by name only, Generate at the right with space above it
  - Results: a Generate Results heading; each result has its name once with the status as plain text opposite; a square preview (the Images grid's size, cropped) on the left, the progress bar over right-aligned actions on the right
  - Keep saves the image at once and opens the Images column's details modal (cropped picture, fields of one width); the image goes into the source document when the modal closes
  - The Images column loads the library again when an image is kept, so it shows if the filter allows
  - Clicking a document image or a generated image opens the same image preview modal

## Implementation Details

- **Subtype from a helper:** Generate image… still passes the document type's subtype, which picks a workflow of the right orientation and becomes the kept image's subtype, but the form no longer shows it.
- **Placing after the modal:** the kept image goes into the document when its details modal closes, so the alt text uses the label the GM settled on.
- **Left as floating:** Details, Shortcuts, Preview and New document came before the modal rule and stay floating panels for now.

### Phase 3 — Shared error panel

- [x] Complete initial implementation
  - Alex: use AnyTale's in-layout error element rather than syncing the drifted library. `FormStatusPanel` (custom-ui `msg/form-status-panel.mjs`) is already in DM Tools' copy of custom-ui, identical to AnyTale's (checked against AnyTale ddfe5870), so nothing was copied
  - `app-ui/error-panel.mjs`: `ErrorPanel({ error })` wraps it with `role="alert"` and takes a string or an `Error`; renders nothing without one
  - Every error caption in the editor now uses it: the helpers, link names, player display, images, new document, generation (form, per-result failure, AnyTale unreachable), and the document, details, settings and preview views

### Phase 4 — Switch AnyTale between Ultron and Vision

- [x] Complete initial implementation
  - Alex (2026-12-15): "a quick and dirty setting to toggle between making requests to Ultron vs Vision". `anytale.host` and `anytale.hosts` in `server/config.json`; `server/features/anytale/` switches image generation and the language model together and saves the choice; the Image Generation column has an "AnyTale on …" select beside Reconnect

### Phase 5 — Settings sections, one-step upload, result layout

- [x] Complete initial implementation
  - Settings has two sections: Campaign (what it showed before) and Image generation (the AnyTale host select and Reconnect, moved out of the column)
  - A generated result's status caption now starts at the top of its picture, with the progress bar and the actions under it
  - Images column Upload opens the file picker at once; the chosen file is uploaded and its details modal opens, as with Keep. The upload form is gone

### Phase 6 — Drag images into documents

- [x] Complete initial implementation
  - Alex (2026-12-15): an image from the Images column can be dragged into a document. Every paragraph of the document view is a landing zone and the image is added directly above it; the empty area at the bottom adds it at the end
  - `images/image-drag.mjs` carries the image; `insertSnippetBefore` in `snippets.mjs` adds the new paragraph; the document saves at once
  - Alex: the drop outline is the column drop zone's 2px dashed highlight border on every paragraph and on the empty space, and that is now the one style for drop areas in DM Tools (`workspace/drop-area.mjs`, used by columns, the open space, dividers and documents)

### Phase 7 — Plain code blocks

- [x] Complete initial implementation
  - Alex (2026-12-15): simplify fenced blocks in the document view; no header bar and no copy-to-clipboard button. A plain boxed `pre` that wraps long lines
