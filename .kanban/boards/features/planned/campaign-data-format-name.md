---
version: 1
id: 'campaign-data-format-name'
boardId: 'features'
status: 'planned'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-30T05:10:00Z'
modified: '2026-12-30T05:10:00Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a6'
metadata:
  feature: 'battle-map-editor'
---

# Campaign Data Format Name

## Goal

The campaign folder format gets a generic name, "pf2e-gmtools-data", in place of "the pf2e-drakonis-data layout". The app then reads as a clean slate to other users and no longer names Alex's own campaign.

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

## Open Questions

1. **Repository mentions** — `pf2e-drakonis-data` is also the real name of Alex's data repository on GitHub. The rule, skill and `.gitignore` mentions of the repository could keep its real name and only stop calling the format by it, or could also be reworded. Renaming the GitHub repository itself is outside the app.
2. **README wording** — README line 20 tells users to point `campaignsRoot` at a `pf2e-drakonis-data` clone. It could describe a pf2e-gmtools-data folder in general, or keep Alex's repository as one example.
3. **Format documentation** — whether "pf2e-gmtools-data" gets a short description of the folder layout (`docs/`, `images/`, `audio/`, `maps/`, `files/`, `cards/`, `card-illustrations/`, `data.json`, and later `tiles/`) in `docs/architecture.md`, or only the name changes.
4. **Archived summary** — leave `2026-12-11-workspace-shell.md` as written, or add a context banner pointing at the new name.
