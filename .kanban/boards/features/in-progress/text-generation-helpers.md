---
version: 1
id: 'text-generation-helpers'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-10-11T01:36:00Z'
modified: '2026-12-11T20:09:47.708Z'
completedAt: null
labels: ['feature']
attachments: []
order: 'a0V'
---

# Text Generation Helpers

## Goal

While writing a document, the GM calls up a helper with a shortcut key combo or by right-clicking. Name helpers generate different types of names (people, places, taverns, factions, items and so on) from a short prompt, and the chosen name is inserted at the cursor.

## Stories

- [ ] `writing-helpers.md` — Writing Helpers
- [ ] `name-generation-service.md` — Name Generation Service

## Tickets

## Notes

- Release 1, feature 3 of 4. Names only: description helpers (rooms, NPC appearance, read-aloud text) were moved to a later feature by Alex on 2026-10-11.
- Replaces the old name generator page (`src/static/js/name-generator.js`), which asked a local Ollama (llama3.2) for 10 names as JSON with a meaning and short description each, and retried up to twice on malformed output.
- Calls go through the server instead of the browser hitting Ollama directly.
- Prompts include the campaign's name and description so results fit the setting.
- Builds the helper framework (trigger, menu, insert at cursor) that the name-linking helper in `document-types-and-links` reuses.
- The LLM backend is a grooming decision: local Ollama as before, or AnyTale's LLM endpoint.
- Groomed 2026-12-11 into `name-generation-service` and `writing-helpers`. Decisions (taken as recommended, no input asked per the Release 1 instruction): local Ollama through the server, with its address and model in `config.json` (`llm.url`, default `http://localhost:11434`; `llm.model`, default `llama3.2`), because the old tool used it and AnyTale's endpoint is not reachable from every machine; the helper key is Ctrl+Space; helpers open from Ctrl+Space or a right-click inside a markdown editor (snippet or whole document), where the cursor is known; name kinds are person, place, tavern, faction and item; each result keeps the old tool's name, meaning and description; a Name generator menu panel keeps the old page's standalone use with copy to clipboard; Insert image lists the campaign's images, matching the old editor's right-click Insert Image.
