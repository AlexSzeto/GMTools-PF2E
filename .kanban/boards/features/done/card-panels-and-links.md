---
version: 1
id: 'card-panels-and-links'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T04:04:55Z'
modified: '2026-12-28T20:11:16.085Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVV'
metadata:
  feature: 'reference-cards'
---

# Card Panels and Links

## Goal

A card shows as a stat block. A `card:` link in a document floats the card over the columns, a right-click lists its actions, and the Cards panel (top menu **Cards**) lists every card with a filter, opens one and starts a new one.

## Tasks

### Phase 1 — The stat block and the card column

- [x] Complete initial implementation
  - New `public/js/app-ui/cards/card-api.mjs`: `fetchCards()`, `fetchCard(name)`, `saveCard(card, originalName)`, `deleteCard(name)`, `cardTarget(name)` (`{ kind: 'card', path: name }`), `cardChanges` (a store bumped after every save or delete, so open views reload).
  - New `public/js/app-ui/cards/stat-block.mjs` `StatBlock({ card })`: the name and type on one line, traits as plain uppercase text (no pills), an illustration from `/campaign-files/<illustration>` when set (`fullFrameImage` drawn as a faded background), then the stat lines: each line's name in bold, its action glyph, then its text with `**bold**`, `*italic*` and `[single]`-style glyphs; `newline` starts a new line, `hr` draws a rule above. Then the description. Action glyphs are text (`◆`, `◆◆`, `◆◆◆`, `◇` free, `⟲` reaction), with the action's name as the title.
  - New `public/js/app-ui/cards/card-view.mjs`: the `card` column view: loads the card by name (reloads on `cardChanges`), shows `StatBlock`, a toolbar with **Edit**, and `ErrorPanel` when the card is gone.
  - New `public/js/app-ui/cards/index.mjs` `cardsFor({ state, registry, links })`, called from `app.mjs`: registers the `card` view.
  - Card router: `GET /api/campaign/cards/illustrations` lists the pictures in `card-illustrations/`, and `GET /campaign-card-art/*artPath` serves one (404 for a missing or non-picture file). `cardImageSrc`: `card-illustrations/…` from there, a web address as is, anything else from the image library.
  - Tests: `stat-block.test.mjs` (lines, rule, glyphs, bold, traits as text, illustration src), `card-view.test.mjs` (loads, shows a missing card's error, reloads after a save).

### Phase 2 — Card links

- [x] Complete initial implementation
  - New `public/js/app-ui/workspace/link-schemes.mjs`: `registerLinkScheme(scheme, toTarget)` and `schemeTarget(href)` (`card:Dagon` → `{ kind: 'card', path: 'Dagon' }`, decoded; null for an unknown scheme).
  - `public/js/app-ui/documents/document-renderers.mjs` `documentRenderers().link`: before the document link check, a registered scheme becomes a `WorkspaceLink` to its target (`data-scheme-link`).
  - `cardsFor`: registers the `card` scheme; `links.registerViewer('card', …)` floats the card (`state.openFloating(cardTarget(name), { title: name })`); link actions **Open in a column** (`state.openColumn` beside, or docks the card when it floats), **Edit card** (opens the editor).
  - Tests: `link-schemes.test.mjs`; a document test that `[Dagon](card:Dagon)` renders a card link and a click floats it.

### Phase 3 — The Cards panel

- [x] Complete initial implementation
  - New `public/js/app-ui/cards/cards-panel.mjs`: filter box (name, type, traits), a `ResultList` of cards (name, with type and traits as the second line); a click floats the card; right-click shows the card link actions; **New card** opens the editor for a new card. Empty campaign: a caption saying there are no cards yet.
  - `cardsFor`: registers the `cards` column view (title Cards) and a top menu entry **Cards** that opens it floating (`{ kind: 'cards', path: 'cards' }`), like Images.
  - Tests: `cards-panel.test.mjs` (lists, filters by trait, click floats, New card opens the editor).
  - `docs/cards.md`: links, the panels.

## Implementation Details

- **Floating size**: floating panels are 560 by 420 px; a stat block scrolls inside.
- **Illustrations:** no sample card sets one; the old app used the value as an address. The campaign layout has a `card-illustrations/` folder, so `card-illustrations/…` names a file there and other paths name image library pictures.
