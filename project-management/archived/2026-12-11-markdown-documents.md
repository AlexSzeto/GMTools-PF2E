# Markdown Documents

> The optional folder on document creation described here was removed in `ui-adjustments` (2026-12-16); see [README.md](README.md).

Completed 2026-12-11 · branch `markdown-documents`

## Goal

Campaign documents open fully formatted in the document column. The GM can edit the whole document as markdown, or edit a single snippet as markdown while the rest stays formatted. New documents can be created, edits autosave, and the footer shows the word count.

## What shipped

- **Story** — Formatted Document View: split documents into snippets (blocks between blank lines, with code fences kept whole), rendered each snippet with custom-ui `Markdown` and document-scale headings, hid front matter, showed campaign images inline and opened them in a floating Image panel.
- **Story** — Document Editing: added saving and creating documents on the server, a shared document session with one-second autosave, double-click snippet editing, a whole-document Edit/Done toggle and the New document menu panel.

## Notable decisions

### Server

- **Writes** go through `PUT /api/campaign/documents/content?path=` and only replace an existing `.md` file inside the campaign `docs/` folder. **Creates** go through `POST /api/campaign/documents` with a title and optional folder; the file name is the title's slug, and an existing file is a 409 rather than an overwrite.

### Client

- **Renderer**: custom-ui `Markdown` with renderer overrides, not a separate markdown library. Headings 1 to 3 use the page-scale `H1`/`H2`/`H3`.
- **Images**: a relative image path is a campaign image served from `/campaign-media/` and shown inline; `../images/` and `./` prefixes from the old app resolve too. External images stay links, so opening a document never contacts another host.
- **Editor**: a plain growing textarea, not a code editor. The old Ace setup is the main thing the rewrite drops; GM notes need no syntax engine.
- **Snippet editing** splices each keystroke into the document as it was when editing began, so the rest of the file stays byte-identical. Escape or a click elsewhere ends editing and keeps the change; Escape is stopped in the editor so it never closes a panel.
- **One text per document**: the document session holds each open document's text, saves one second after the last edit, when its last column closes and on page unload. The workspace opens a document in one column only, so sharing matters for later views of the same file (links, helpers).
- **Titles in notices** fall back to the column title for a document that is not in the file browser list yet.

## Deferred / descoped

- No visual check in a real browser was possible in the build environment (all checks ran in happy-dom); the layout of the editors needs a look on a real screen.
- Right-click Insert Name and Insert Image inside a snippet move to `text-generation-helpers`, as planned.
