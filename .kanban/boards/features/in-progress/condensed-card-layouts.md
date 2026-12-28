---
version: 1
id: 'condensed-card-layouts'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T21:45:00Z'
modified: '2026-12-28T21:45:00Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'z9t'
---

# Party cards fill the panel; link cards share a line

## Goal

Reverses part of the "one format for every condensed card" decision (`card-link-previews.md`, 2026-12-28). The Party panel's members use the panel's full width instead of 200px. In a document, a line made only of several homebrew or rules links draws their condensed cards side by side, wrapping, instead of falling back to plain links.

## Tasks

- [x] Complete initial implementation
  - `public/js/app-ui/party/party-panel.mjs` `panelClass`: `& .member { width: 100%; }`, so each member's condensed card fills the panel (two classes, so it wins over `condensedCardClass`'s 200px).
  - `public/js/app-ui/documents/document-renderers.mjs`: new exported `cardLinks(tokens)`: the paragraph's links, each `{ link, index }`, when every other part is only spaces, commas or semicolons and every link's scheme draws a card (`schemeCard`, `schemeTarget`), else `null`. The `paragraph` arm (with `linkCards`) draws one link as before; two or more as a `div` (`data-link-card-row`, flex, wrapping, the theme's small gap) of the scheme's cards, each with that link alone (its rendered child) as its fallback.
  - Tests: `party.test.mjs` (a member card's computed width is not 200px: it is `100%` of the panel); `link-card.test.mjs` (`[Dagon](<card:Dagon>) [Fireball](rules:spell/fireball?rank=4)` on one line draws two link cards in one `[data-link-card-row]`; a line with a link and other words stays a paragraph of links); `document-renderers` unit test of `cardLinks` (two links with a comma between → both; a word between → `null`; a link to a document → `null`).
  - Docs: `docs/documents.md` (link card: several on one line), `docs/party.md` (members fill the panel); note the reversal in the done card `card-link-previews.md`.

## Implementation Details

- Link cards in documents and hover previews stay 200px; only the Party panel's members change width.
- A row's card that cannot load (a missing homebrew or entry) shows its link alone, struck through as a missing rules link is.
