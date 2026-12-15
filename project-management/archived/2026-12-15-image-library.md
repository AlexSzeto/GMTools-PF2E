# Image Library

Completed 2026-12-15 · branch `image-library` (PR #8, merged 2026-12-14; archived on `image-generation`)

## Goal

Campaign images became first-class links in documents. A link or inline image opens a full-sized preview on a click and lists its actions on a right-click, the Insert image helper filters the library by subtype and tag, and an Images column uploads images and edits each image's label, subtype and tags.

## What shipped

- **Story** — Image Library Data: the server lists every campaign image with label, subtype and tags, saves details in the campaign's `data.json`, and accepts uploads.
- **Story** — Image Links and Full-Sized Preview: image links and inline images open a full-sized preview and list image actions on a right-click.
- **Story** — Images Panel With Upload: the library with text and subtype filters, detail editing and upload.
- **Story** — Insert Image by Subtype and Tag: the Insert image helper filters by subtype and tag and can insert a text link.
- **Ticket** — Images Column, Subtype Dropdown and Menu Keys: Images became a workspace column; keyboard keys work in context menus; Ctrl/Cmd+Enter finishes an edit.
- **Ticket** — Drag Columns by Their Title Bar: columns swap or move by dragging their title bar.
- **Ticket** — Image Details Modal and Drag Feedback: details edit in a modal that saves on blur; a dragged column shows at half opacity.
- **Ticket** — Panel Cleanup: hearts for favorites, action buttons at each panel's top right, a full-outline drag picture, Close all on the open space.
- **Ticket** — Reopen Columns at Their Last Width: each column reopens at its last width (`layout.widths` in GM data).
- **Ticket** — Panel and Paragraph Menus, Name Generator Modal: right-click menus for panels and paragraphs; the name generator became a modal.

## Notable decisions

- Alex asked for the release without stops (2026-12-14), so open questions took the recommended option.
- **Image details** live in `data.json` `images`, where the old app kept them (`{ label, path, tags }`), with an optional `subtype`. Every other key and entry field is kept on rewrite.
- **Subtypes** are location, portrait, item and map. An entry without one gets it from its tags or file name prefix (`npc-`, `character-` give portrait; `battlemap-` gives map), so old campaigns sort themselves.
- **Uploads** are the raw request body (`POST /api/campaign/images?name=`), so no multipart dependency.
- Saves on blur listen for `focusout`: Preact's `onBlur` did not fire under happy-dom, and `focusout` works in both.
- Context menu z-index sits between Modal and the Select popover.

## Deferred / descoped

- Deleting and renaming image files from the panel: both move or remove campaign files; waiting until Alex asks.
