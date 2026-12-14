---
version: 1
id: 'favorite-star-in-groups'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T05:16:16Z'
modified: '2026-12-14T05:21:44.156Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a0VV'
metadata:
  feature: 'ui-polish'
---

# Favorites Also Show in Their Own Group, Starred

## Problem

A favorite document shows only in the Favorites group and disappears from its type's group.

## Fix

- Keep the Favorites group at the top.
- A favorite also stays in its own type's group (or Uncategorized), with a star in front of its name there.
- Every document row in every group leaves the same space in front of its name, so starred and unstarred names line up: unstarred rows get an empty slot the width of the star.
- Starring or unstarring from the toolbar or the right-click action updates both places at once.
- Note: this reverses the Release 1 decision that a favorite shows only under Favorites (`groupDocuments` in document-types.mjs).
