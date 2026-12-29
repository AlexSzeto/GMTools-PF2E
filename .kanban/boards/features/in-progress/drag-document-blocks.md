---
version: 1
id: 'drag-document-blocks'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-29T10:33:41Z'
modified: '2026-12-29T10:33:41Z'
completedAt: null
labels: ['story']
attachments: []
order: 'h0Zz'
metadata:
  feature: 'fast-follow'
---

# Drag Document Blocks

## Goal

In a document's formatted view, a block (a snippet: text between blank lines) can be dragged. Dropped on another block of the same document, the two swap places. Dropped into another document, a block is copied there verbatim, except a block that is only a heading, which becomes a heading link titled "Heading Text (Document Title)".

## Tasks

### Phase 1 — Swap, copy and heading links

- [x] Complete initial implementation
  - New `public/js/app-ui/documents/block-drag.mjs`: `BLOCK_DRAG_TYPE` (`application/x-gmtools-block`), `startBlockDrag`, `endBlockDrag`, `isBlockDrag`, `readBlockDrag` (the same shape as `images/image-drag.mjs`), plus `blockHeading(text)` (the heading's plain text when the block is a single heading, else null), `blockHeadingSlug(documentText, block)` (the heading's slug, numbered like `headingSlugs` when the document repeats it) and `blockDropMarkdown(block, toPath)` (the block's text, or `[Heading (Title)](relative-path#slug)` for a heading block)
  - `public/js/app-ui/documents/snippets.mjs`: `swapSnippets(text, a, b)` swaps two snippets and leaves every other byte as it was; `moveSnippetToEnd(text, snippet)`
  - `public/js/app-ui/documents/document-view.mjs` `FormattedDocument`: editable snippets are `draggable` (not while one is being edited, and not when the drag starts on an image or link inside, which keep their own drags); the body's drop handling takes block drags as well. Same document: on a block, swap; under the last block, move to the end; on itself, nothing. Another document: insert `blockDropMarkdown` above the block it lands on, or at the end. The target shows the dashed drop outline, as for images
  - The paragraph tooltip becomes "double-click to edit, drag to move or copy, right-click for more"
  - Tests: `block-drag.test.mjs` (heading detection, slug numbering, link text and relative path, square brackets escaped) and `snippets.test.mjs` (swap in both orders, move to end); a `document-editing.test.mjs` case each for a same-document swap, a paragraph copied into another document and a heading dropped as a link, asserting the saved text
  - `docs/documents.md`: describe the drag

## Implementation Details

- Alex, 2026-12-29: "In document view mode, allow content blocks to swap by dragging and dropping one block into another within the same document. if a non-header is dropped into a different document, it is copied and inserted verbatim into the new document; if it is block containing only a heading, create a heading link instead. The link text should use the format "Heading Text (Document Title)", for example, "The Gaping Maw (Stormhaven)" where "The Gaping Maw" is the heading and "Stormhaven" is the document title."
- **Block** = a snippet from `splitSnippets`, the unit the view already edits on double-click.
- **Heading link** = `[text](other.md#slug)` from the heading-links story; the slug is GitHub's (`headingSlug`), and a heading repeated in the source document gets `-1`, `-2` in document order.
- The source document is not changed by a drop into another document (a copy, `dropEffect` copy); a same-document drop is a move (`dropEffect` move).
- The drag's `text/plain` is the block's text, so dropping it into a markdown editor inserts it.
- Trade-off: a draggable block starts a drag where a mouse drag used to select text, so selecting text in the formatted view needs Edit.
