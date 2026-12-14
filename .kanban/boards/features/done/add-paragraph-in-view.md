---
version: 1
id: 'add-paragraph-in-view'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T05:16:16Z'
modified: '2026-12-14T05:21:44.190Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a0VVV'
metadata:
  feature: 'ui-polish'
---

# Add a Paragraph Without the Full Editor

## Problem

Adding text to a document means opening the whole-document editor, even for one new paragraph.

## Fix

- Below the last snippet in the formatted view there is an empty slot ("Add a paragraph…").
- Clicking it opens a markdown editor for one new snippet, the same as snippet editing; saving appends it to the end of the document with a blank line before it, and the slot moves below it.
- Leaving it empty adds nothing. Autosave and word count work as for other snippets.
