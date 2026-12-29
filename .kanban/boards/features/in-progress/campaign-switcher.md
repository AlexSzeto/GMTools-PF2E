---
version: 1
id: 'campaign-switcher'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T22:52:00Z'
modified: '2026-12-28T22:52:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a1'
metadata:
  feature: 'release-6'
---

# Campaign Switcher

## Goal

The GM switches between the campaigns in the campaigns folder, creates new ones, and edits a campaign's name and description, from a Campaigns modal opened by clicking the campaign name in the top menu.

## Tasks

### Phase 1 — Campaign list and switching

- [x] Complete initial implementation
  - `server/features/campaign/campaigns.mjs` (new) `createCampaignList({ campaignsRoot, gmData, campaign })`: `list()` gives every folder in the campaigns root as `{ id, name, description }` (from its `data.json`, else the title-cased folder name), sorted by name, with `current`; `create({ name, description })` makes a folder named `slugify(name)` (a number added when taken) with the campaign subfolders, `data.json` and the welcome document; `update(id, { name, description })` rewrites those two fields of that campaign's `data.json`, keeping the rest; `switchTo(id)` sets gm-data `campaign` and runs `campaign.ensureFolder()`
  - `server/features/campaign/campaigns-router.mjs` (new): `GET /api/campaigns`, `POST /api/campaigns`, `PUT /api/campaigns/:id`, `PUT /api/campaigns/current` (`{ id }`); bodies checked against `server/resource/schemas/campaign-entry.schema.json` (new: `name` required non-empty string, `description` string), 400 on failure, 404 for an unknown id
  - `server/server.mjs`: mount the router
  - Tests: `server/features/campaign/campaigns.test.mjs` (list from folders, create slug and collision, update keeps other fields, switch changes gm-data and creates missing folders) and `campaigns-router.test.mjs` (400 on a missing name, 404 on an unknown id)
  - `public/js/app-ui/forms.mjs` (new): `useFormRecord(saved)` and `formButtonStates(recorded, dirty)`, the Save/Revert helpers the client rules name
  - `public/js/app-ui/workspace/campaigns-panel.mjs` (new): a `campaigns` modal panel (`kind: 'modal'`, title Campaigns) holding a `DynamicList` of campaigns; each row is a pattern B form (Name, Description; Save, Revert, no Delete); the current campaign's title ends in "(current)"; a header action "Switch to this campaign" (`log-in` icon) saves the layout, calls `PUT /api/campaigns/current` and reloads the page; Add campaign adds an unsaved row that Save creates
  - `public/js/app-ui/workspace/top-menu.mjs`: the campaign name opens the Campaigns modal (tooltip "Campaigns") instead of closing every column
  - Test `public/js/app-ui/workspace/campaigns-panel.test.mjs`: the name opens the modal listing the campaigns; saving a new row POSTs it; switch PUTs `current` and reloads
  - `docs/workspace.md`: a Campaigns section
- [x] Rebuild the Campaigns modal as a table (docs/list-conventions.md)
  - `public/js/app-ui/workspace/campaigns-panel.mjs`: `CampaignsPanel` uses `ItemTable` with Name and Description columns, both labels edited in place (`PUT /api/campaigns/:id`); the current campaign has the chevron, a row click switches, "New campaign" in the last row adds one; no reorder and no delete; `DynamicList` and the campaign forms go
  - `public/js/app-ui/workspace/campaigns-panel.test.mjs` rewritten for the table: the chevron, switching by a row click, editing a name and a description in place, adding by Enter

## Implementation Details

- No campaign delete: removing a campaign folder is destructive and was not asked for. A folder can still be removed by hand.
- Combat, the player display and the GM's open layout stay in gm-data across a switch today; once `saved-layouts` lands, the layout belongs to the campaign.
- Switching reloads the page so every panel, library and cache starts from the new campaign; the server services already read `campaign.getFolder()` on each call.
