---
version: 1
id: 'formatted-document-view'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-11T20:00:23Z'
modified: '2026-12-11T20:02:35.260Z'
completedAt: '2026-12-11T20:02:35Z'
labels: ['story']
attachments: []
order: 'a0'
metadata:
  feature: 'markdown-documents'
---

# Formatted Document View

## Goal

A document opens fully formatted in its column: document-scale headings, lists, tables, read-aloud code fences and the campaign's images, with front matter hidden. Each snippet (a block between blank lines) renders on its own so later stories can edit one at a time. Clicking an image opens it larger in a floating panel.

## Tasks

### Phase 1 — Snippets and the formatted view

- [x] Complete initial implementation
  - `public/js/app-ui/documents/snippets.mjs`: `splitFrontMatter(text)` → `{ frontMatter, body, bodyStart }`; `splitSnippets(text)` → `[{ text, start, end }]` with offsets into the whole document; a blank line ends a snippet except inside a code fence; `replaceSnippet(text, snippet, next)` splices one snippet back without touching the rest (tests: fences with blank lines stay one snippet, several blank lines, front matter, CRLF, round trip leaves the file byte-identical)
  - `public/js/app-ui/documents/document-renderers.mjs`: custom-ui `Markdown` renderer overrides: headings on the document scale; `image` renders an `<img>` for campaign images (a relative path such as `portrait-iga.jpg` or `./maps/keep.png` resolves to `/campaign-media/<path>`), while an external image stays a link; clicking a campaign image calls `onImage(src, alt)`
  - `public/js/app-ui/documents/document-view.mjs`: loads the document (`useDocumentText`), renders each snippet as its own block (`data-snippet` index) with the renderers, reports the word count; registered as the `document` column view in place of the raw text view
  - Image panel: floating `image` panel showing the picture at up to the panel size, its alt text and file name
  - Tests: snippets, image path resolution, a document renders headings and an image from `/campaign-media/`

## Implementation Details

- **Snippet**: the blocks a document is made of, separated by a blank line. A fenced code block (` ``` ` or `~~~`) is one snippet even with blank lines inside, because campaign docs use fences for read-aloud text.
- Offsets let an edit replace exactly one snippet, so a document that is never edited never changes on disk, and an edited one changes only where it was edited.
- The old app rewrote every non-http image link to `/campaign/media/<path>`; GMTools does the same with `/campaign-media/`, which serves the campaign `images/` folder.
- Campaign images render inline because they come from the GM's own folder; external images stay links (custom-ui's default) so opening a document never contacts another host.
