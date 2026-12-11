---
version: 1
id: 'name-linking-helper'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-11T20:18:30Z'
modified: '2026-12-11T20:31:07.517Z'
completedAt: '2026-12-11T20:31:07Z'
labels: ['story']
attachments: []
order: 'a0VV'
metadata:
  feature: 'document-types-and-links'
---

# Name-Linking Helper

## Goal

The GM asks for link suggestions while editing, and the helper finds names of known characters, locations, factions and other typed documents in the text that are not linked yet. Each suggestion shows where it is, and the GM links or skips it one by one, so common words that happen to match a name are never linked silently.

## Tasks

### Phase 1 — Find and apply link suggestions

- [x] Complete initial implementation
  - `findLinkSuggestions(text, documents, fromPath)`: whole-word, case-sensitive matches of each typed document's label and aliases outside existing links, code, headings' link syntax and front matter; longer names win over names inside them; skips the document's own names; one suggestion per name with every position it occurs at
  - `applyLinkSuggestion(text, suggestion, occurrence)`: wraps that occurrence in a markdown link relative to the edited document
  - `Link known names…` writing helper: a floating panel listing suggestions (name, target, the line it is on), with Link (first unlinked occurrence), Link all, and Skip; it works on the editor it came from and updates as links are added
  - Tests: matching rules (word boundaries, longer names, existing links and code skipped, aliases), applying keeps the rest byte-identical, the panel links one and skips another
