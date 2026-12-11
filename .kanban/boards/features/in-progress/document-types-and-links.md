---
version: 1
id: 'document-types-and-links'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-10-11T01:36:00Z'
modified: '2026-12-11T20:18:30.745Z'
completedAt: null
labels: ['feature']
attachments: []
order: 'a0'
---

# Document Types and Links

## Goal

Every document has a type such as character, location, faction or session. The file browser groups documents by type and keeps favorites at the top. Left-clicking a document link opens it in an adjacent column, and right-clicking lists its actions. Typed documents get a formatted preview as a floating panel. A floating relationship search panel finds related documents and adds links to them, and a helper detects names of known characters, locations and so on and links them.

## Stories

- [ ] `document-links.md` — Document Links
- [ ] `name-linking-helper.md` — Name-Linking Helper
- [ ] `document-types.md` — Document Types

## Tickets

## Notes

- Release 1, feature 4 of 4.
- Favorites replace the old pinning (docs, cards, rules, images) and are stored in GM data.
- Existing docs have no type and land in an Uncategorized group until set. The old `data.json` docs list (label, path, tags) can seed the first pass.
- Grooming decisions: how a type is stored (front matter vs. folder per type) and the link syntax (markdown links vs. `[[name]]` style).
- Each type's preview panel shows that type's key fields (for example a character's role and faction, a location's region); fields per type are decided at grooming.
- The name-linking helper reuses the helper framework from `text-generation-helpers`, and suggests links for the GM to confirm rather than editing silently, because common words can match names.
- Groomed 2026-12-11 into `document-types`, `document-links` and `name-linking-helper`. Decisions (taken as recommended, no input asked per the Release 1 instruction): the type is a `type:` line in YAML front matter, so files stay where they are and old folders keep working; links are ordinary markdown links to document paths (relative to the linking document, or from `docs/` with a leading `/`), so files stay readable in any markdown viewer; suggested types are character, location, faction, session, world and item, and any other type the GM writes gets its own group; one file per NPC for new characters, while the old shared `characters.md` still opens unchanged; favorites are a list of paths in GM data; preview fields per type are character (role, ancestry, faction, location), location (region, ruler), faction (leader, base), session (date), item (owner, level) and `aliases` for every type; the relationship search and the name-linking helper both live in the writing-helper list; seeding types from the old `data.json` docs list is left for later, since its labels ("Location - Stormhaven") cover only a few documents.
