---
version: 1
id: 'campaign-workspace-layout'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-11T19:44:18Z'
modified: '2026-12-11T19:51:43.864Z'
completedAt: '2026-12-11T19:51:43Z'
labels: ['story']
attachments: []
order: 'a0'
metadata:
  feature: 'workspace-shell'
---

# Campaign Workspace Layout

## Goal

Opening GMTools loads the campaign named in GM data and shows the confirmed layout: a top menu with the campaign's name and description, a file browser listing the campaign's documents, a document column with resizable resource columns beside it, and a footer with word count, open column count and notifications.

## Tasks

### Phase 1 — Server: config, GM data and the campaign folder

- [x] Complete initial implementation
  - Carry the vr180-studio scaffold over (Express 5, `server/core/`, vendored `public/js/custom-ui/`, `public/lib/`, vitest) and rename it to GMTools (`public/index.html` title, `README.md`, `docs/architecture.md`, `docs/server.md`)
  - `server/config.default.json` and `server/resource/schemas/config.schema.json`: `serverPort` 3290 and `campaignsRoot` (default `campaigns`, resolved against the project root when relative)
  - New domain `server/features/gm-data/` (`repository.mjs`, `sanitizer.mjs`, `service.mjs`, `router.mjs`, tests) persisting `server/database/gm-data.json` with `campaign` (folder id, default `example-campaign`); registered in `server/core/data-versions.mjs` at version 1 with `server/resource/schemas/gm-data.schema.json`
  - New domain `server/features/campaign/`: resolves the campaign folder, creates the pf2e-drakonis-data layout (`docs/`, `images/`, `audio/`, `maps/`, `files/`, `card-illustrations/`, `data.json`) when missing without touching existing files, and serves `GET /api/campaign` (`{ id, name, description }`), `GET /api/campaign/documents` (every `.md` under `docs/`, recursive, as `{ path, label }`), `GET /api/campaign/documents/content?path=` (raw text) and `/campaign-media/*` (static files from `images/`)
  - Paths outside the campaign folder are rejected with 400 (assert `../` traversal returns 400)

### Phase 2 — Client: menu, file browser, columns and footer

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/workspace-shell.mjs`: grid of top menu, body (file browser + columns) and footer, filling the viewport
  - `public/js/app-ui/workspace/top-menu.mjs`: campaign name (click returns to an empty workspace) and description, then one button per registered menu entry
  - `public/js/app-ui/workspace/file-browser.mjs`: lists documents by label, sorted, with a filter box; left-click opens the document in the document column
  - `public/js/app-ui/workspace/columns.mjs`: the document column first, resource columns to its right; each column has a header with its title and a close button; opening a target that is already open scrolls to its column and flashes it; dividers drag to resize (minimum 240 px)
  - `public/js/app-ui/workspace/footer.mjs`: word count of the document column, open column count, latest notification with its time
  - `public/js/app-ui/workspace/workspace-state.mjs`: signals for columns, notifications and word count, with `openColumn`, `closeColumn`, `notify` (unit tests for open, reopen-scrolls, close, and notification order)
  - Document columns show the raw text until `markdown-documents` replaces the viewer

## Implementation Details

- **GM data**: the server-side JSON file for the GM's own state (which campaign to load, later favorites and the open layout). It replaces the old app's `config.json` `campaign.current` and `dm/<name>/data.json`.
- **Campaign folder**: `<campaignsRoot>/<gmData.campaign>/`, the same layout as `pf2e-drakonis-data/<campaign>/`. Pointing `campaignsRoot` at a pf2e-drakonis-data clone loads old campaigns in place.
- **Campaign name and description** come from the folder's `data.json` (`name`, `description`), as in the old app. A created `data.json` holds `{ id, name, description: '' }` with the name made from the id (`shadow-of-ashes` → `Shadow Of Ashes`).
- **Document label**: the first `# ` heading if the file starts with one, else the file name title-cased without `.md`.
- **Target**: `{ kind: 'document', path }`, the shape every column and link uses. A column's id is `<kind>:<path>`.
- Port 3290 avoids vr180-studio's 3180 and the old app's 5000.
