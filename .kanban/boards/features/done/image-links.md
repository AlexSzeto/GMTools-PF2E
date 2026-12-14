---
version: 1
id: 'image-links'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T08:00:00Z'
modified: '2026-12-14T07:56:27Z'
completedAt: '2026-12-14T07:56:27Z'
labels: ['story']
attachments: []
order: 'a2'
metadata:
  feature: 'image-library'
---

# Image Links and Full-Sized Preview

## Goal

A markdown link to an image, or an inline image, is a workspace link: a click opens a full-sized preview, and a right-click lists the image's actions.

## Tasks

### Phase 1 — Image targets in documents

- [x] Complete initial implementation
  - Add `campaignImagePath(href)` to `public/js/app-ui/documents/document-renderers.mjs`: the path under `images/` of a relative image link, or null
  - In `documentRenderers`, render a link whose path ends in an image extension as a `WorkspaceLink` with target `{ kind: 'image', path }`, and give inline images the same click and right-click behaviour
  - Add `public/js/app-ui/images/` with `image-preview-panel.mjs` (full-sized panel: the image as large as fits, its label, subtype and tags, and a button per image action) and `index.mjs` (`imagesFor({ state, registry, links })` registers the panel, the image viewer and the image actions)
  - Image actions: View full size, Edit details (opens the Images panel on that image), Insert in document is left to the helper
  - Replace `openImage` in `document-view.mjs` with viewing the image target; keep the old floating `image` panel registered so a saved layout that holds it still opens
  - Tests: links to images render as image links, clicks open the preview, right-click lists the actions, external images stay plain

## Implementation Details

- An **image target** is `{ kind: 'image', path }`, `path` relative to the campaign `images/` folder and decoded.
- The preview's action buttons come from `links.getLinkActions(target)` minus View full size, so actions that later features register (send to player display) show there too.
