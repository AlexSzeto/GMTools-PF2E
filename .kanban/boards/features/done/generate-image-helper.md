---
version: 1
id: 'generate-image-helper'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-15T00:45:00Z'
modified: '2026-12-17T00:43:27.075Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'image-generation'
---

# Generate Image From a Document

## Goal

While editing a document, the GM picks "Generate image…" from the writing helpers. The Image Generation column opens with the selected text as the prompt and the document's type as the subtype, and a result kept from it goes into that document as an inline image.

## Tasks

### Phase 1 — The helper

- [x] Complete initial implementation
  - Register the helper `generate-image` in `public/js/app-ui/helpers/index.mjs`: opens the column with `{ prompt: editorSelection(editor), subtype, source: { editor, path } }`
  - Subtype from the document type: character → portrait, location → location, item → item, otherwise the column's last choice
  - Jobs started from the helper remember their source document; after Keep, the image markdown goes in at the editor's cursor when that editor is still open, otherwise it is added as a new paragraph at the end of the source document
  - Tests: the helper opens the column with the prompt, the subtype from the document type, insertion at the cursor, appending when the editor has closed
