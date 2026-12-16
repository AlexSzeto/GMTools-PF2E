---
version: 1
id: 'document-types-no-folders'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-16T23:40:00Z'
modified: '2026-12-16T23:40:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'i1'
metadata:
  feature: 'ui-adjustments'
---

# Document Types Without Folders

## Goal

Documents are organised by session favorites and type, not folders: New document has no folder, every document type field is a free-text autocomplete of the known types, and the file action reads Open.

## Tasks

### Phase 1 — Types and folders

- [ ] Complete initial implementation
  - `public/js/app-ui/documents/new-document-panel.mjs`: remove the Folder input and the `folder` argument of `createCampaignDocument`; the Type field becomes custom-ui `AutocompleteInput` (single string) whose suggestions are `knownTypes(state.documents.value)`.
  - `server/features/campaign/service.mjs` `createDocument` and `router.mjs`: drop `folder`; a new document is always `docs/<slug>.md`. Tests in `service.test.mjs` / `router.test.mjs` updated.
  - `public/js/app-ui/workspace/document-types.mjs`: new `knownTypes(documents)` returns the suggested types then every other type in use, lower-case, unique. Test.
  - `public/js/app-ui/documents/document-view.mjs`: the edit-mode Document type `Select` becomes an `AutocompleteInput`; the typed type is written on Enter or when the field loses focus.
  - `public/js/custom-ui/io/autocomplete-input.mjs`: additive `id` prop passed to the inner `Input`, so the field has a label association.
  - `public/js/app-ui/workspace/builtins.mjs`: the `open-beside` action label "Open beside" becomes "Open".
  - Docs: `docs/documents.md`, `docs/workspace.md`.
