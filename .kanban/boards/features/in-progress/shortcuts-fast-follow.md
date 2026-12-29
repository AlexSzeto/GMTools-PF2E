---
version: 1
id: 'shortcuts-fast-follow'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-29T19:01:44Z'
modified: '2026-12-29T19:01:44Z'
completedAt: null
labels: ['feature']
attachments: []
order: 'h0'
---

# Shortcuts Fast Follow

## Goal

Keyboard shortcuts for the things a GM reaches for mid-session, starting with a shortcut system that opens any top menu entry from a key combination set in Settings, plus the small fixes that come up along the way, shipped on one branch, one PR and one review server, as a release is.

## Stories

- [ ] `menu-shortcuts.md` — Menu Shortcuts
- [ ] `panel-open-focus.md` — Panel Open Focus
- [ ] `sidebar-document-delete.md` — Sidebar Document Delete
- [ ] `sidebar-scrollbar-gap.md` — Sidebar Scrollbar Gap

## Tickets

- [ ] `tooltip-outlives-anchor.md` — Tooltip Outlives Its Anchor

## Notes

- From Alex: "Open another fast follow feature for GMTools, this time focused on keyboard shortcuts in interactions (along with other small fixes that inevitably pops up)."
- Branched from `main` at 6af8705, after Fast Follow (PR #22) merged.
- The review copy runs on 3293 against copies of the campaigns; 3290 holds the live Drakonis data and is left alone.
