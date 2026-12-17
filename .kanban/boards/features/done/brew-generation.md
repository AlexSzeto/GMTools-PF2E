---
version: 1
id: 'brew-generation'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T02:30:00Z'
modified: '2026-12-17T00:43:26.551Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVV'
metadata:
  feature: 'ambient-brews'
---

# Brew Generation

## Goal

Picking Brew as the Type in the Generation column offers AnyTale's Text to Sound workflow, and Keep adds the sound to the library as a brew.

## Tasks

### Phase 1 — Brew as a generation type

- [x] Complete initial implementation
  - `server/features/image-generation/service.mjs` `start`: an audio workflow also takes `subtype: 'brew'`; `keep` of a brew job uploads with `kind: 'ambience'` (label and tags, no type).
  - `public/js/app-ui/image-generation/generation-api.mjs` `workflowsForSubtype`: `'brew'` gives the audio workflows with Text to Sound ones first, then by name.
  - `public/js/app-ui/image-generation/generation-panel.mjs`: the Type options end with **Brew**; the prompt placeholder suits a sound. Keep of a brew opens the track details modal as for music.
  - Tests: server (`router.test.mjs`) a brew job keeps into `ambiences`; client (`generation-panel.test.mjs`) Brew lists Text to Sound first and generates with `subtype: 'brew'`.
  - `docs/images.md` Music section and `docs/sound.md`: brews can be generated.
