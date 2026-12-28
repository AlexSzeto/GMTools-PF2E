---
version: 1
id: 'card-link-previews'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T18:05:00Z'
modified: '2026-12-28T20:11:16.049Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVV'
---

# Card link previews on hover

## Goal

Hovering a link to a homebrew or a rules entry shows that entry's condensed card in a hover panel 200px wide: creatures as the condensed stat block, anything else as its name, type and level and up to six lines of its description. A link that a document already draws as a condensed card keeps its own tooltip. Every condensed card (a document's link cards, the Party panel's members and the preview) has one format: 200px wide, the heading, the stats line when it has one, then up to six lines of its description.

## Tasks

### Phase 1 — A tooltip that holds a card

- [x] Complete initial implementation
  - `public/js/custom-ui/overlays/tooltip.mjs` (additive): `show(content, anchorX, anchorY, sourceEl, options)` takes an optional fifth argument `{ width, bare }`. `width` (px) fixes the box's width instead of measuring it; `bare` drops the box's padding, background, blur and border, and its `white-space: pre-wrap` (the shadow and corner radius stay), so the content draws its own frame. `content` may be a Preact node as well as a string. New `tooltipHandlers(ctx, content, options)` and `useTooltipHandlers(content, options)` pass `options` through. Without options, everything works as before.
  - Tests in `public/js/custom-ui/overlays/tooltip.test.mjs`: a node shown with `{ width: 200, bare: true }` renders inside the tooltip box at 200px with no padding; a string with no options still gets the padded glass box.

### Phase 2 — One condensed card format

- [x] Complete initial implementation
  - `public/js/app-ui/cards/condensed-card.mjs`: `CONDENSED_CARD_WIDTH = 200` and `CONDENSED_EXCERPT_LINES = 4`. `condensedCardClass` sets `width: 200px` and owns the description clamp (`.excerpt`: `-webkit-line-clamp: 4` with an ellipsis, paragraphs with no margin, links in it not clickable, so a click goes to the card). `CondensedCard` takes `excerpt` (the description: markdown, drawn with `EntryText`), plus `rolls`, `vars` and `links` for it, and draws it under the stats line in `.excerpt` (`data-condensed-excerpt`); no excerpt, no block.
  - `condensedCardClass` heading: `align-items: flex-start` (was `center`), so when a long name wraps onto several lines the type and level (`Creature 3`) stay on the top line (Alex, 2026-12-28).
  - `public/js/app-ui/documents/link-card.mjs`: the clamp style moves out of `linkCardClass` into the shared class. Export `loadLinkShown(target)` (today's private `loadShown`), which now gives a creature its `body` (and `rolls`) too, and a new `CondensedLinkCard({ shown, links, ...rest })` that draws a loaded entry through `CondensedCard`, with `excerpt` for creatures and everything else. `LinkCard` draws through it: a document link card is 200px wide and shows four lines of the description, a creature's under its stats line.
  - Party: `server/features/party/service.mjs` `resolveMember` fills in `description` (the card's `body`, `''` when none); `public/js/shared/party-format.mjs` `RESOLVED_FIELDS` and `server/resource/schemas/party.schema.json` gain `description` (string), so it is never stored. `public/js/app-ui/party/party-panel.mjs` `PartyMember` passes it as `excerpt`. Members are 200px wide.
  - Tests: `condensed-card.test.mjs` (an excerpt renders in `data-condensed-excerpt` with the 4-line clamp; the card is 200px wide; no excerpt, no block); the document link card tests' two-line assertions become four, and a homebrew link card shows its stats line and its description; `server/features/party/service.test.mjs` (`resolveMember` gives the card's body as `description`, and a saved party stores none); the Party panel shows a member's description.
  - `docs/documents.md` or `docs/cards.md` (where link cards are described) and `docs/party.md` (members): the one format.
- [x] Six lines of description on every condensed card
  - `public/js/app-ui/cards/condensed-card.mjs`: `CONDENSED_EXCERPT_LINES` 4 → 6 (Alex, 2026-12-28). Comments in `condensed-card.mjs` and `public/js/app-ui/documents/link-card.mjs` say six lines.
  - Tests: the clamp assertions in `public/js/app-ui/cards/condensed-card.test.mjs` and `public/js/app-ui/documents/link-card.test.mjs` read `line-clamp:6`.
  - `docs/documents.md`, `docs/party.md`, `docs/rules.md`: six lines.
- [x] Items show a stats line
  - `public/js/app-ui/cards/condensed-card.mjs`: new `itemStats(entry)` → the `[label, value]` pairs of a rules item's `stats` labelled Price, Category, Damage and AC Bonus, in that order, leaving out any the item lacks and a Price of `—` (none). Values as the stat block shows them: `Price 15 gp; Category martial; Damage 1d8 slashing`, `Price 2 gp; Category medium; AC Bonus +3` (Alex, 2026-12-28).
  - `public/js/app-ui/documents/link-card.mjs` `loadLinkShown`: an entry of kind `item` gets `stats: itemStats(entry)`, so a document link card and a link preview of an item draw the stats line, like a creature's numbers, above its description.
  - Tests: `condensed-card.test.mjs` (`itemStats` for a weapon, an armor, a shield with AC Bonus but no Category, and a price-only gem; nothing for an item with none); `public/js/app-ui/documents/link-card.test.mjs` (an item link card shows `Price 2 gp; Category medium; AC Bonus +3` above its description).
  - `docs/documents.md` (link cards): an item's stats line.

### Phase 3 — Rules and homebrew links show their card

- [x] Complete initial implementation
  - New `public/js/app-ui/cards/link-preview.mjs`: `useLinkPreview(target, links)` returning `{ onMouseEnter, onMouseLeave }`. On mouse enter it starts `loadLinkShown(target)` and, once loaded and while the pointer is still on the link, shows `CondensedLinkCard` through the tooltip with `{ width: CONDENSED_CARD_WIDTH, bare: true }`, anchored where the pointer entered; mouse leave hides it. A target that cannot be loaded shows nothing.
  - `public/js/app-ui/rules/entry-block.mjs` `RulesLink`: an existing entry's link spreads `useLinkPreview(rulesTarget(href), links)`. This covers every rules link: in entry text, traits, items, spells and inline document links. A struck-through link to a missing entry keeps its text tooltip.
  - `public/js/app-ui/documents/document-renderers.mjs` `link` arm: an inline `card:` link (the `WorkspaceLink` with `data-scheme-link`) spreads `useLinkPreview` through a small `CardSchemeLink` component, since the renderer is not a component. A link alone in its paragraph is still a `LinkCard` with its own tooltip and no preview.
  - Tests in `public/js/app-ui/documents/link-card.test.mjs` (`link previews`, which shares its document setup, now inside a `TooltipProvider`): hovering a spell's rules link shows a 200px tooltip with `Spell 3` and the body in the 4-line excerpt; hovering an inline homebrew link shows its condensed stat block (HP, AC); leaving hides it; a missing entry shows its "no entry" text, not a card; a link card alone in a document paragraph shows its own tooltip, not a preview.
  - `docs/rules.md` (In the workspace) and `docs/documents.md` or `docs/cards.md`: the hover preview.

## Implementation Details

- **Card links**: links whose target is a homebrew (`card:` scheme) or a rules entry (`rules:` scheme). Both are drawn as `WorkspaceLink`s; rules ones through `RulesLink`.
- **The exception**: a link alone in its document paragraph is already drawn as a condensed card (`LinkCard`, story `document-link-cards`), so it gets no preview. A card link inside a sentence of a document is an ordinary inline link and does get one. Alex's reason for the exception was that those links already show the card, which is only true of the ones on their own line.
- **Why the tooltip:** it already has the 600 ms delay, the flip at the viewport's edges, the touch suppression and the self-dismiss when the link leaves the page. `HoverPanel` (`custom-ui/overlays/hover-panel.mjs`) follows the cursor and takes pointer events, which a preview does not need. The card ignores the pointer, like any tooltip.
- **Loading first**: the preview asks for the entry on mouse enter and calls `show` once it has it, so the tooltip measures the finished card and its flip is right. Rules entries are cached for the page's life (`link-card.mjs`); a homebrew is fetched on each hover, as the link card does.
- **Look**: the condensed card's own box (`condensedCardClass`: card background and border) at 200px wide, the tooltip's elevated shadow kept on the card. Four lines of the description. Alex asked for one format for every condensed card (2026-12-28): the same 200px width and four lines of description on a document's link cards and the Party panel's members, creatures included, under their stats line.
- Not in this story: buttons that show a card or an entry (the tracker's names, conditions and uses, Rules and Homebrews results) keep their text tooltips.

## Reversed in part 2026-12-28

Alex reversed the one-width part of the one-format decision: the Party panel's members fill the panel's width, and several link cards on one line of a document sit side by side (`condensed-card-layouts.md`). Link cards and hover previews stay 200px.
