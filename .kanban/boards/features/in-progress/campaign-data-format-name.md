---
version: 1
id: 'campaign-data-format-name'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-30T05:10:00Z'
modified: '2026-12-30T07:53:46.555Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a0VVVVV'
metadata:
  feature: 'battle-map-editor'
---

# Campaign Data Format Name

## Goal

The campaign folder format gets a generic name, "pf2e-gmtools-data", in place of "the pf2e-drakonis-data layout". The app then reads as a clean slate to other users and no longer names Alex's own campaign.

## Tasks

### Phase 1 — The pf2e-gmtools-data name

- [x] Complete initial implementation
  - `README.md` line 5: campaign folders from the old DM tools load in place, in the pf2e-gmtools-data format. Line 20: point `campaignsRoot` at a folder of pf2e-gmtools-data campaign folders, with no Drakonis example.
  - `docs/architecture.md`: the `campaign` domain says "the pf2e-gmtools-data format"; a new "Campaign data (pf2e-gmtools-data)" section lists each folder and `data.json` with one line on what it holds.
  - `server/features/campaign/service.mjs`: the file header and the `CAMPAIGN_SUBFOLDERS` comment say pf2e-gmtools-data.
  - `.claude/rules/planning.md`: the `AlexSzeto/pf2e-drakonis-data` reference row keeps the repository's real name and says its campaign folders are in the pf2e-gmtools-data format.
  - Left as they are: the skills' and `.gitignore`'s mentions of the real repository and its `reference/` clone, test fixtures (`server/core/config.test.mjs`'s sample path, Drakonis names), and the dated archive summary `2026-12-11-workspace-shell.md`.
  - Check: `grep -rn "drakonis-data"` outside `reference/`, `node_modules/`, the archive and this card finds only the real repository's mentions and the test path.

## Notes

- From Alex (2026-12-30): "other than the data format maybe needing a more generic ID (maybe just "pf2e-gmtools-data"?) the rest are fine to leave in, especially for test cases that a regular user is not expected to see." It was folded into this feature as a polish story.
- Test fixtures that use Drakonis names (Stormhaven, Uruzad, Iga and others), and the Pathbuilder fixture `pathbuilder-hodor.json`, stay as they are.

## Research

Researched 2026-12-29 at `9993e26`.

- **Nothing stored depends on the name.** No campaign `data.json`, `server/database/*.json` or `server/config.json` on 3290 contains "drakonis-data". The one `.mjs` file outside tests that mentions it is `server/features/campaign/service.mjs`, in two comments (the file header and the `CAMPAIGN_SUBFOLDERS` JSDoc). No code reads the name.
- **Where it names the format** (the rename's targets):
  - `README.md` line 5: "Campaign folders from `pf2e-drakonis-data` load in place."
  - `README.md` line 20: "Point it at a `pf2e-drakonis-data` clone to use existing campaigns."
  - `docs/architecture.md` line 28: "read in place in the pf2e-drakonis-data layout".
  - The two comments in `server/features/campaign/service.mjs`.
- **Where it names the real repository** `AlexSzeto/pf2e-drakonis-data`, Alex's campaign data repo, which the planning rules use as a reference:
  - `.claude/rules/planning.md` (the references table and the `reference/` clone path).
  - `.claude/skills/create-story/SKILL.md`, `create-ticket/SKILL.md` and `groom-story/SKILL.md` (`reference/pf2e-drakonis-data/`).
  - `.gitignore` line 160 (the comment on `reference/`).
- **Tests:** `server/core/config.test.mjs` line 20 uses `/data/pf2e-drakonis-data` as a sample absolute path.
- **History:** `project-management/archived/2026-12-11-workspace-shell.md` line 23 says campaign folders keep the pf2e-drakonis-data layout. Archive summaries are dated records.

## Decisions

Groomed 2026-12-30 by the agent under Alex's go-ahead to continue the feature without stopping: the real repository keeps its name where it is cited as a reference, and only the format is renamed; the README describes a pf2e-gmtools-data folder in general, with no Drakonis example; `docs/architecture.md` gets a short layout description; the archived summary stays as written.
