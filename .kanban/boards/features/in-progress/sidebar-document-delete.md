---
version: 1
id: 'sidebar-document-delete'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-29T20:24:25Z'
modified: '2026-12-29T20:24:25Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'h3'
metadata:
  feature: 'shortcuts-fast-follow'
---

# Sidebar Document Delete

## Goal

Right-clicking a document in the documents sidebar offers **Delete**, which asks for confirmation (the same dialog Edit Details' Delete shows) before the document is deleted.

## Tasks

### Phase 1 — Delete in the sidebar's document menu

- [x] Complete initial implementation
  - `public/js/app-ui/documents/document-details.mjs`: new `confirmDeleteDocument(state, path)` shows the Delete Document dialog (`showDialog`, `['Delete', 'Cancel']`) and deletes with `deleteDocument` only on Delete, resolving to whether it deleted. `DocumentDetailsModal`'s `remove` uses it, so both places ask the same question.
  - `public/js/app-ui/workspace/link-actions.mjs`: `getLinkActions(target, { place })` passes `place` to an action's `when`, so an action can be listed in one place only. `WorkspaceLink` (`workspace-link.mjs`) takes a `place` prop and passes it; `FileBrowser` (`file-browser.mjs`) draws its document links with `place="sidebar"`.
  - `public/js/app-ui/documents/index.mjs` (`documentsFor`): registers the `document` link action `delete` (label "Delete", icon `trash`, after a divider, `when` the place is `sidebar`), which runs `confirmDeleteDocument`; a failed delete shows the server's reason as an error notification.
  - Tests in `documents/sidebar-delete.test.mjs`: the sidebar's document menu lists Delete last; Cancel deletes nothing; Delete sends `DELETE /api/campaign/documents?path=…` and the document leaves the sidebar; a document link inside a document does not list Delete.

## Implementation Details

**Only in the sidebar.** Document links inside documents share the same right-click menu; a Delete there would sit one slip away from following a link, so it is listed for `place: 'sidebar'` only.

**Menu order.** Open, Edit Details, Add to Favorites, then a divider and Delete, last, so it is not next to the item under the pointer when the menu opens.
