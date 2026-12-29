---
version: 1
id: 'helpers-prefill-selection'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-29T10:10:56Z'
modified: '2026-12-29T10:10:56Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'h0Zv'
metadata:
  feature: 'fast-follow'
---

# Helpers Start from the Selected Text

## Goal

When a writing helper that opens a picker is started from a document editor (Insert Image…, Insert Audio…, Link to Document…, Link to Rules or a Homebrew…), its search or filter field starts with the text selected in the editor, as the name helpers and Generate Image… already do.

## Tasks

### Phase 1 — The selection fills the picker

- [x] Complete initial implementation
  - `public/js/app-ui/helpers/index.mjs`: the `insert-image`, `insert-audio` and `link-document` helpers open their panel with `query: editorSelection(editor).trim()`; `public/js/app-ui/rules/index.mjs`: the `link-rules` helper does the same for `rules-link-helper`
  - `public/js/app-ui/images/images-panel.mjs` `ImagesPanel` and `public/js/app-ui/sound/sound-panel.mjs` `SoundPanel`: a new `initialFilter` prop starts the Filter field (default `''`)
  - `public/js/app-ui/helpers/image-helper-panel.mjs` `ImageHelperPanel` and `public/js/app-ui/helpers/audio-helper-panel.mjs` `AudioHelperPanel`: take `query` and pass it as `initialFilter`
  - `public/js/app-ui/helpers/link-helper-panel.mjs` `LinkHelperPanel`: takes `query` and starts its search with it (the search runs at once)
  - `public/js/app-ui/rules/rules-search.mjs` `RulesSearch`: a new `initialQuery` prop starts the search field; `RulesLinkHelperPanel` in `public/js/app-ui/rules/index.mjs` takes `query` and passes it
  - Tests: `public/js/app-ui/helpers/image-helper.test.mjs`, `public/js/app-ui/helpers/link-helper.test.mjs` and the rules link helper's test: with text selected, the helper's filter or search field holds it and the results are filtered by it; with nothing selected, the field is empty
  - Docs: `docs/helpers.md` (Insert image, Insert audio, Link to document) and `docs/rules.md` (Link to Rules or a Homebrew…)

## Implementation Details

- From Alex: "When a context action starts for a document's edit text (insert image/audio, link to document/rule/homebrew), the corresponding modal should prefill its search/filter field with the currently selected text, as they already do for text generation requests."
- The selection is read with `editorSelection(editor)` from `helpers/editor-targets.mjs`, as the name helpers do. Inserting still replaces the selection (`insertIntoEditor`).
