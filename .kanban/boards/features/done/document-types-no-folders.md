---
version: 1
id: 'document-types-no-folders'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-16T23:40:00Z'
modified: '2026-12-17T00:43:27.000Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVV'
metadata:
  feature: 'ui-adjustments'
---

# Document Types Without Folders

## Goal

Documents are organised by session favorites and type, not folders: New document has no folder, every document type field is a free-text autocomplete of the known types, and the file action reads Open.

## Tasks

### Phase 1 — Types and folders

- [x] Complete initial implementation
  - `public/js/app-ui/documents/new-document-panel.mjs`: remove the Folder input and the `folder` argument of `createCampaignDocument`; the Type field becomes custom-ui `AutocompleteInput` (single string) whose suggestions are `knownTypes(state.documents.value)`.
  - `server/features/campaign/service.mjs` `createDocument` and `router.mjs`: drop `folder`; a new document is always `docs/<slug>.md`. Tests in `service.test.mjs` / `router.test.mjs` updated.
  - `public/js/app-ui/workspace/document-types.mjs`: new `knownTypes(documents)` returns the suggested types then every other type in use, lower-case, unique. Test.
  - `public/js/app-ui/documents/document-view.mjs`: the edit-mode Document type `Select` becomes an `AutocompleteInput`; the typed type is written on Enter or when the field loses focus.
  - `public/js/custom-ui/io/autocomplete-input.mjs`: additive `id` prop passed to the inner `Input`, so the field has a label association.
  - `public/js/app-ui/workspace/builtins.mjs`: the `open-beside` action label "Open beside" becomes "Open".
  - Docs: `docs/documents.md`, `docs/workspace.md`.
- [x] Name in the markdown edit form, Type in Edit details
  - `public/js/app-ui/documents/document-view.mjs`: the whole-document edit form's top row holds a **Name** field (an `Input`, committed on Enter or when it loses focus, through `renameDocument`) in place of the Document type field; an empty name shows an error and is not saved.
  - `public/js/app-ui/documents/document-details.mjs`: the Edit details modal holds the **Document type** autocomplete (the field moved from the edit form, written to front matter through the document session and saved at once) in place of the Name field; Delete stays.
  - Tests: `document-types-ui.test.mjs` sets the type in Edit details; `document-editing.test.mjs` renames from the edit form. Docs: `docs/documents.md`.
- [x] Name and Type in both the edit form and Edit details
  - `public/js/app-ui/documents/document-details.mjs`: exports `DocumentNameField` (moved from `document-view.mjs`) and `DocumentTypeField`; the Edit details modal holds Name, then Document type, then Delete.
  - `public/js/app-ui/documents/document-view.mjs`: the whole-document edit form's top row holds Name and Document type side by side.
  - Tests: `document-types-ui.test.mjs` (both fields in both places; each saves), `links-and-builtins.test.mjs` (the modal's Name renames). Docs: `docs/documents.md`, `docs/workspace.md`.
