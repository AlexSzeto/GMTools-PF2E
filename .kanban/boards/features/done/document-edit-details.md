---
version: 1
id: 'document-edit-details'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-16T22:40:00Z'
modified: '2026-12-17T00:43:26.851Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVV'
metadata:
  feature: 'ui-adjustments'
---

# Document Edit Details

## Goal

Documents finish editing with Ctrl+Enter, lose the Preview action, and 'Edit details' opens a modal to rename or delete the document.

## Tasks

### Phase 1 — Edit details

- [x] Complete initial implementation
  - `public/js/app-ui/documents/document-view.mjs`: the whole-document `MarkdownEditor` gets `onAccept` that ends edit mode, so Ctrl+Enter acts as Done editing. Test asserts it.
  - `public/js/app-ui/documents/index.mjs`: the `preview` link action and panel are removed, with `preview-panel.mjs` and its test.
  - `DELETE /api/campaign/documents?path=` (`server/features/campaign/router.mjs`, `service.mjs` `deleteDocument`): keeps the text in the document's history (`before-delete`), then removes the file. Router and service tests.
  - `public/js/app-ui/workspace/builtins.mjs`: the `details` action is labelled "Edit details" and opens a modal (`document-details`, `kind: 'modal'`) holding a Name input that renames the document (sets its first `# ` heading through the document session's save, then retitles open columns) and a Delete button (confirmation, closes its columns, drops it from the document list and favorites). Tests in `links-and-builtins.test.mjs`.
