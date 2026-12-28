---
version: 1
id: 'document-link-cards'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T12:30:00Z'
modified: '2026-12-28T20:11:16.239Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVV'
---

# Card links in documents show as condensed cards

## Goal

In a document's view mode, a link to a homebrew or a rules entry that stands on its own line shows as a condensed card: PCs and creatures as the Party panel's condensed stat block, anything else as its name, type and level and up to two lines of its description. A click opens it in the Card Grid, a right-click offers Edit homebrew, Join encounter and What links here where they apply, and a homebrew or a Rules and Homebrews result dragged into a document inserts its link where it is dropped.

## Tasks

### Phase 1 — One condensed card for the party and documents

- [x] Complete initial implementation
  - New `public/js/app-ui/cards/condensed-card.mjs`: `creatureNumbers(cardOrEntry)` (`{ maxHp, ac, perception, fort, ref, will }` from a card or library creature: `hp`, `ac`, `perception`, `saves`), `condensedStats(numbers)` (the `[label, value]` pairs the Party panel shows: HP, AC, Perception, Fort, Ref, Will, only those set), `condensedCardClass(theme)` (the card box: stat block text, card background and border, the heading without its rule) and `CondensedCard({ name, type, stats, children, ...rest })` (an `article`: the heading with `name` and `type` slots, the stats line, then `children`).
  - `public/js/app-ui/party/party-panel.mjs` `PartyMember` renders through `CondensedCard`; `memberStats` becomes `condensedStats` (its test moves with it). The panel looks and behaves as before.
  - Tests in `public/js/app-ui/cards/condensed-card.test.mjs`: `creatureNumbers` from a card and from a library creature; `condensedStats` leaves out what is not set and signs the modifiers; `CondensedCard` renders name, type and the stats line.

### Phase 2 — A link on its own line is a condensed card

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/link-schemes.mjs` `registerLinkScheme(scheme, toTarget, { render, card })`: `card({ token, target, links })` draws a link that is alone in its paragraph; new `schemeCard(href)` returns it or null.
  - `public/js/app-ui/documents/document-renderers.mjs` `documentRenderers`: a `paragraph` arm. A paragraph whose only content (spaces aside) is one link with a scheme that has a `card` renderer draws that card instead of the paragraph; any other paragraph is drawn as before.
  - New `public/js/app-ui/cards/link-card.mjs` `LinkCard({ target, token, links, fallback })`: loads a homebrew (`fetchCard`, again when `cardChanges` changes) or a rules entry (`fetchRulesEntry`). A creature (every homebrew, and a library creature) is a `CondensedCard`: name, `creatureType`, stats. Any other entry is a `CondensedCard` with name and `entryType` and its `body` (what a stat block shows under its rule: no traits, no stat lines) as `EntryText`, cut to two lines with an ellipsis. While loading it shows a quiet one-line card with the link's text; when the target cannot be loaded it draws `fallback` (the inline link, so a missing rules entry is still struck through).
  - A click (or Enter) on the card views its target (`links.viewTarget`: the Card Grid). A right-click lists, of the target's link actions, those with id `edit` (Edit homebrew), `add-to-combat` (Join encounter) and `links-here` (What links here), and stops there, so the paragraph's own menu does not open. A double-click still edits the paragraph.
  - Register `card` renderers in `public/js/app-ui/cards/index.mjs` (`card:`) and `public/js/app-ui/rules/index.mjs` (`rules:`).
  - Tests in `public/js/app-ui/documents/document-view.test.mjs` (or a new `link-card.test.mjs`): a homebrew link alone in a paragraph shows its condensed stat block; a spell link shows `Spell 3` and its body with the clamp style; a link inside a sentence stays a link; a click opens the Card Grid; a right-click lists only the three actions that apply (no What links here on a homebrew, no Join encounter on a spell); a missing rules entry falls back to the struck-through link.

### Phase 3 — Drop a homebrew or a result into a document

- [x] Complete initial implementation
  - `public/js/app-ui/documents/document-view.mjs` `FormattedDocument`: besides images and audio, the body takes card drags (`isAnyCardDrag`): a Rules and Homebrews result or a Card Grid card. As with images, the drop outline marks the paragraph it goes above, or the end; the drop inserts the link as its own paragraph there (`insertSnippetBefore` / `appendSnippet`) and saves.
  - The link: a homebrew `homebrewLinkMarkdown(name)` (an Elite or Weak card keeps its `?adjustment=`), a rules entry `[Name](rules:<id>)` with the dragged title, or, from a grid card with no title, the entry's summary name, else its id.
  - Tests: dropping a homebrew result above a paragraph inserts `[Dagon](<card:Dagon>)` there and saves; dropping a rules result at the end appends `[Fireball](rules:spell/fireball)`; the inserted paragraph renders as a condensed card; nothing is taken while the document is being edited.
  - `docs/documents.md` (or wherever document view is described) and `docs/cards.md`: the condensed link cards and the drop.

## Implementation Details

- **"On its own line"** means a paragraph whose only content is the link (spaces aside). A link inside a sentence (`the [priest](card:Dagon) waits`) stays an inline link: a card in the middle of a sentence would break it. A drop always inserts its own paragraph, so dropped links show as cards. (Decided while grooming; say if every card link should become a card.)
- **Condensed stat block**: the Party panel's look, with no ⋯ button or drag: heading `Grom` · `Cleric 3`, line `HP 40; AC 18; Perception +9; Fort +8; Ref +5; Will +11`.
- **Other entries**: heading `Fireball` · `Spell 3`, then the body clamped with `display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden`.
- **Actions**: ids from `public/js/app-ui/cards/index.mjs` (`edit`), `public/js/app-ui/combat/index.mjs` (`add-to-combat`, on homebrews and library creatures) and `public/js/app-ui/rules/index.mjs` (`links-here`, rules entries only, hidden when nothing links there).
- View mode only: the editor shows the markdown as before.
