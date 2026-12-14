---
version: 1
id: 'send-to-display'
boardId: 'features'
status: 'groomed'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T10:00:00Z'
modified: '2026-12-14T10:00:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'b4'
metadata:
  feature: 'player-display'
---

# Send Images to the Player Display

## Goal

Every image link, inline image, image preview and Images panel entry can be sent to the player display as the background or as the left or right portrait.

## Tasks

### Phase 1 — Image actions

- [ ] Complete initial implementation
  - Register the image link actions "Show as background", "Show on the left" and "Show on the right"; each updates that slot and notifies the GM
  - A portrait-subtype image lists the left and right actions first; every other image lists the background first
  - Update `.claude/rules/client.md` (the player screen is the second page) and `docs/images.md`
  - Tests: each action sends its slot; the actions show in the context menu and the preview
