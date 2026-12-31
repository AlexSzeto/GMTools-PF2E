---
version: 1
id: 'search-clear-button'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-31T08:30:00Z'
modified: '2026-12-31T08:30:00Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'b2'
metadata:
  feature: 'battle-map-editor'
---

# Search Clear Button

## Goal

Every search or filter field in GM Tools has a plain X icon button inside its border, at the right, that clears the text. The button shows only while the field has text.

## Tasks

### Phase 1 — SearchInput, used by every search and filter field

- [x] Complete initial implementation
  - New `public/js/app-ui/search-input.mjs` `SearchInput`: custom-ui `Input` with every prop passed through, plus `onClear`. While `value` is not empty it sets `buttonProps` to `{ icon: 'x', color: 'transparent', tooltip: 'clear', onClick }`: custom-ui's embedded field button (one size down, inset at the right inside the border), themed with no outline or background. The click calls `onClear()` and puts the focus back in the field. With no text there is no button and no extra right padding.
  - Replace `Input` with `SearchInput` (adding `onClear` that sets the value to `''`) in:
    - `public/js/app-ui/combat/conditions.mjs` (Find a condition)
    - `public/js/app-ui/documents/document-search.mjs` (Find in documents)
    - `public/js/app-ui/helpers/link-helper-panel.mjs` (Find a document)
    - `public/js/app-ui/images/images-panel.mjs` (Filter, in both the panel and pick mode)
    - `public/js/app-ui/map-editor/import-tiles-modal.mjs` (Manage Tiles Filter, through `applyFilter('')`)
    - `public/js/app-ui/map-editor/maps-panel.mjs` (filter maps)
    - `public/js/app-ui/map-editor/tile-library.mjs` (Tiles Filter)
    - `public/js/app-ui/rules/rules-search.mjs` (rules and homebrew search)
    - `public/js/app-ui/sound/sound-panel.mjs` (Filter, in both the panel and pick mode)
    - `public/js/app-ui/workspace/file-browser.mjs` (filter documents)
  - Tests (`public/js/app-ui/search-input.test.mjs`) assert: no button while empty; a button with no background or border colour (`transparent`) once there is text; a click calls `onClear` and focuses the field. One caller test (the Tiles filter) asserts the button clears the filter and shows every tile again.
  - Docs: `docs/list-conventions.md` gets a "Search and filter fields" rule pointing at `SearchInput`; `.claude/rules/client.md` names it in the GM Tools editor rules.

## Implementation Details

- **Why app-ui, built on custom-ui's embedded button.** custom-ui's `Input` has no clear button of its own. Its `buttonProps` button already sits inside the border at the right, one size down, and `Button` has a `transparent` colour (no background, no border, a faint hover). So the clear button is that embedded button themed `transparent`, and `SearchInput` only decides when it shows and what it does: no change to custom-ui.
- **Not covered.** Fields that only look up a value to set (the document type `AutocompleteInput`s, `ChipAutocompleteInput`) are not search or filter fields. Search fields inside custom-ui components (the `Select` and `AutocompleteInput` browse modals) are shared library code and are left alone.

## Notes

- From Alex (2026-12-31): "All search/filter inputs gets an X icon button (no outline or background) inside the border of the input element, aligned inside and toward the right edge of the input's border. the button clears the input text, and is not visible when the search/filter input has no text. If these inputs are all based on custom-ui inputs, a customized version app-ui version of the input may be necessary since the styling is different even if the clear button is built in. If the custom-ui input clear button can be themed to match my description, do that instead."
