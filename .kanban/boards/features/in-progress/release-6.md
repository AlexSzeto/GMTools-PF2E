---
version: 1
id: 'release-6'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-28T22:52:00Z'
modified: '2026-12-28T22:52:00Z'
completedAt: null
labels: ['feature']
attachments: []
order: 'g0'
---

# Release 6: Campaigns, Sessions and Layouts

## Goal

The GM can keep several campaigns in DM Tools and switch between them, run a campaign as an ordered list of sessions, and save the open panels as named layouts, either for every session or for one, and switch between them in one click.

## Stories

- [ ] `campaign-switcher.md` — Campaign Switcher
- [ ] `session-list.md` — Session List
- [ ] `saved-layouts.md` — Saved Layouts
- [ ] `release-6-tweaks.md` — Release 6 Tweaks
- [ ] `initiative-adding.md` — Initiative Adding
- [ ] `layout-lock.md` — Layout Lock

## Tickets

## Notes

- **One branch, one PR, one review server for the release.** The plan named three features (campaign-management, session-management, layouts); they ship as stories of this one feature so the branch name matches one card.
- From Alex: "Campaigns, sessions, and layouts are all lists of data objects. For sessions, order matters. Since the former two are never used in session or in session prep, modals are fine; layouts need a modal for a different reason - the layout UI itself must exist outside of the rest of the layout that it changes." So each is a `kind: 'modal'` panel holding a `DynamicList` whose rows use the pattern B Save/Revert/Delete form.
- The catch-all ticket (`release-6-tweaks`) holds Alex's small changes: no party level, and documents rearranged by drag and drop.
- Until this release, DM Tools loaded the campaign named by `campaign` in `server/database/gm-data.json`.
