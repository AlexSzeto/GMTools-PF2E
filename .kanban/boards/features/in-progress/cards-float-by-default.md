---
version: 1
id: 'cards-float-by-default'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T23:30:00Z'
modified: '2026-12-28T23:30:00Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'z9q'
---

# Cards float by default

## Goal

Opening a homebrew or a rules entry floats it instead of putting it in the Card Grid. Rule-kind entries still go to the Rulebook. The Card Grid is where cards go only when asked: **Open in the Card Grid**, a drop onto the grid, or docking a floating card. This reverses the Card Grid card's decision that a link click puts a card in the grid.

## Tasks

### Phase 1 — Float instead of grid

- [x] Complete initial implementation
  - `public/js/app-ui/cards/index.mjs`: `openCard` calls `state.openFloating(cardTarget(name, adjustment), { title })`; new `openCardInGrid` (`state.openInGrid`) runs the **Open in the Card Grid** (`open-column`) link action.
  - `public/js/app-ui/rules/index.mjs`: `openRulesEntry` sends `rule/…` hrefs to `openRulebook` and floats everything else; new `openRulesEntryInGrid` runs the `open-column` action.
  - `openHref` in `public/js/app-ui/rules/index.mjs`: a link with no query (`spell/fireball`) finds a panel already open at its rank (`rules:spell/fireball?rank=3`, which an unranked spell points itself at) in the columns, floating panels or grid, so a second click focuses it rather than floating a second copy; `openRulesEntry` and `openRulesEntryInGrid` both use it. Test in `rules.test.mjs`: two clicks leave one `?rank=3` panel, a `?rank=5` link opens its own, and Open in the Card Grid moves the open one into the grid.
  - Every default goes through `links.viewTarget`, so these two functions cover them all: document links and link cards, Rules and Homebrews results, What links here, links inside cards and the Rulebook, the Party panel's names, the Initiative panel's names, its row menu's Show the homebrew / Show the stat block, and condition clicks.
  - Tests changed to expect `state.floating.value` instead of `state.gridCards.value`: `cards.test.mjs` (card link, adjustment link, homebrew result), `add-to-combat.test.mjs` (Join encounter now through the floating card's **Homebrew actions** menu button; Show the stat block), `initiative.test.mjs` (name clicks, row menu, elite row), `link-card.test.mjs` (click), `party.test.mjs` (name click), `rulebook.test.mjs` (a spell link in the Rulebook), `rules.test.mjs` (homebrew result). Tests about grid behaviour open their card with `state.openInGrid` (`cards.test.mjs` size test, `rules.test.mjs` rank change in a slot).
  - Docs: `docs/workspace.md` (Where cards go; Floating panels, Cards), `docs/cards.md` (Links; Finding homebrews), `docs/rules.md` (`rules:` links; Rules and Homebrews panel), `docs/documents.md` (link card click), `docs/party.md` (name click), `docs/combat.md` (Show the stat block, name click, condition click). The done `card-grid.md` card's decision line notes the reversal.

## Implementation Details

- A card already open anywhere (grid, floating, docked) is focused where it is, not opened again (`openFloating` already does this).
- New floating cards use the existing cascade (`startPosition` in `columns.mjs`: from the top left, each new one offset), at 350 × 490.
- Unchanged: drops onto the grid add there, a floating card's Dock and a drag onto the grid put it in the grid, and Float still floats a grid card.
