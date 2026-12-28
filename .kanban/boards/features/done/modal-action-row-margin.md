---
version: 1
id: 'modal-action-row-margin'
boardId: 'features'
status: 'done'
priority: 'low'
assignee: null
dueDate: null
created: '2026-12-28T16:00:00Z'
modified: '2026-12-28T20:11:16.389Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a0VVVVVVVVVVVVVVVV'
---

# Modal action rows sit apart from the content

## Goal

In every modal, the action row (the last row, holding buttons such as Save, Create or Delete) has a top margin as tall as the space under the modal's title, so the actions read as their own group.

## Tasks

- [x] Complete initial implementation
  - `public/js/custom-ui/overlays/modal-base.mjs`: export `MODAL_TITLE_MARGIN = '16px'` (additive), and use it for `BaseHeader`'s `marginBottom` in `overlays/modal.mjs` (`Modal`) and `overlays/dialog.mjs` (both dialogs), where it is the literal `"16px"` today.
  - New `public/js/app-ui/modal-actions.mjs`: `MODAL_ACTIONS_STYLE = { marginTop: MODAL_TITLE_MARGIN }`, the inline style for a modal panel's action row.
  - Apply it to the last action row of each registered modal panel that has one:
    - `documents/new-document-panel.mjs` (the Create row)
    - `documents/document-details.mjs` (`DocumentDetailsModal`, the Delete row)
    - `documents/save-conflict-panel.mjs` (the Keep / Copy / Overwrite row)
    - `documents/history-panel.mjs` (the Restore this version row)
  - Tests: in each of those four components' test files, the action row's inline `margin-top` is `16px`.

## Implementation Details

- **Audit (2026-12-28)**: the modals are the panels registered with `kind: 'modal'` (drawn by `ModalPanelHost` in custom-ui `Modal`), the components that render custom-ui `Modal` directly, and `showDialog` / prompt dialogs.
  - Registered modal panels with no closing action row, unchanged: image picker and sound picker (Images / Sound panel in pick mode), image preview, name / image / audio / link helpers, name linking (its buttons are per suggestion), rules link helper. The name helper's Generate row is mid-form, above the results, so it is not the closing row.
  - Modals that pass their buttons as `Modal`'s `footer` (party rename / remove, party import, Pathbuilder import, build from tables, visual card editor, initiative modals) and `showDialog` dialogs already get a 20px top margin from custom-ui (`BaseFooter marginTop="20px"`, collapsing with the content's 20px bottom margin). They are left as they are: custom-ui is shared code, and changing its spacing is not an additive change.
