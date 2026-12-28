---
version: 1
id: 'rulebook-panel'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T20:20:00Z'
modified: '2026-12-28T20:20:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'z9l'
---

# Rulebook panel

## Goal

Rules of the Rule kind are long text with tables, so they get their own panel, the **Rulebook**, which shows one entry at a time across the panel's whole width. It can be docked (and resized like any column) or floated. Following a rule link inside the Rulebook replaces the entry and grows a breadcrumb trail; a link from anywhere else starts a new trail. Rulebook entries can be favorited for the session, and a Favorites modal lists them. Rule results in Rules and Homebrews drag into the Rulebook, not the Card Grid.

## Tasks

### Phase 1 — The Rulebook, breadcrumbs and drag and drop

- [x] Complete initial implementation
  - New `public/js/app-ui/rules/rulebook.mjs`:
    - `RULEBOOK_KIND = 'rulebook'`; the panel's target is `{ kind: 'rulebook', path: <rules href or ''> }`.
    - `isRulebookHref(href)`: whether a rules href's id is of the Rule kind (`rule/…`).
    - `rulebookTrail`: a store holding the breadcrumb trail, a list of rules hrefs whose last is the shown entry.
    - `openRulebook(state, href, { inside })`: replaces the entry of the open Rulebook (docked: `replaceColumn`; floating: `replaceFloating`), or opens a new one floating. With `inside`, the href is added to the trail (if it is already in the trail, the trail is cut back to it); without `inside`, the trail becomes just `[href]`. `href` may be '' for an empty Rulebook (top menu).
    - `RulebookView({ column, state, links })`: the actions row (heart, then menu), the breadcrumbs, then the entry's `EntryBlock` at full width; an empty Rulebook says how to open a rule. Its `links` model sends Rule-kind links to `openRulebook(…, { inside: true })` and every other link to the app's links. When the trail's last href is not the panel's (a restored layout), the trail resets to the panel's href.
    - `Breadcrumbs({ trail, onPick })`: the entry names (summary name, else `rulesTitle`) separated by `›`; every crumb but the last is a link-styled button (the document paragraph link style) that goes back to that entry, cutting the trail there. Hidden when the trail has one entry.
    - The whole view is a drop area: while a Rule result from Rules and Homebrews is dragged over it, it shows `dropAreaBorder(theme, true)` (transparent border of the same width when idle), and a drop opens that entry (an outside open, so the trail resets).
  - `public/js/app-ui/rules/index.mjs` `rulesFor`:
    - Register the `rulebook` column view (title "Rulebook", width 640, floating height 560) and a top menu entry **Rulebook** (icon `book`) that opens it (empty, or focuses the open one).
    - `openRulesEntry(state, href)`: a Rule-kind href opens in the Rulebook (outside open); other kinds stay in the Card Grid.
    - The `open-column` link action is labelled **Open in the Rulebook** for Rule-kind targets (still **Open in the Card Grid** for others).
  - `public/js/app-ui/workspace/card-grid.mjs`: new `RULEBOOK_DRAG_TYPE` marker; `startCardTargetDrag(event, target, { title, text, rulebook })` also sets the marker when `rulebook` is true; the grid's drop zones (`useCardDrop` `accepts` and the target drop) refuse a drag carrying the marker. New export `isRulebookDrag(event)`.
  - `public/js/app-ui/rules/rules-search.mjs`: a result whose kind is `rule` starts its drag with `rulebook: true`. Documents still take it as a link card (they read the card target type).
  - Tests in `public/js/app-ui/rules/rulebook.test.mjs`: an outside open resets the trail; an inside link click (a `rules:rule/…` link in the entry) replaces the entry and adds a crumb; clicking the first crumb goes back and cuts the trail; a spell link inside the Rulebook goes to the app's links (the Card Grid), not the Rulebook; a Rule result's drag carries the marker and the Card Grid's end slot does not accept it while the Rulebook does; dropping it on the Rulebook opens it with a one-entry trail.

### Phase 2 — Favorites

- [x] Complete initial implementation
  - `RulebookView`: a heart button left of the menu, the same as documents (small, `primary` while a favorite, `secondary` otherwise, tooltip "Add to favorites"/"Remove from favorites"), toggling the favorite key `rules:<entry id>` with `toggleFavorite` (`workspace/favorites.mjs`), so it belongs to the current session like every favorite. No heart on an empty Rulebook.
  - The Rulebook's actions menu gets **Favorites** (icon `heart`), which opens the `rulebook-favorites` modal (registered in `rulesFor`, kind `modal`): a `ResultList` of the session's `rules:` favorites by name (summary name, else `rulesTitle`), each a `ResultItem` that opens the entry in the Rulebook (outside open) and closes the modal, with a small heart button beside it that removes it from favorites. With none, it says so.
  - Favorites are not shown anywhere else: the document, image and sound lists already ignore keys they do not know.
  - Tests in `rulebook.test.mjs`: the heart adds and removes `rules:rule/<id>` (saved through `PUT /api/campaign/session/favorites`); the modal lists the favorites, a click opens the entry, and the row's heart removes it.
  - Docs: `docs/rules.md` (a Rulebook section) and `docs/workspace.md` (the menu entry, drop rule) .

## Implementation Details

**Choices made while grooming** (Alex asked for these to be settled with reasonable defaults and listed):

1. **Only Rule-kind entries go to the Rulebook.** Spells, conditions, actions, creatures, items and the rest keep opening in the Card Grid, from anywhere, including links inside the Rulebook. Alex's reason for the panel is Rule-kind entries and their tables, and the Card Grid's condensed size suits the others. Likewise, "rules list items can no longer be dragged into the card grid" is read as Rule-kind results; other results still drag into the grid.
2. **One Rulebook.** The panel is a single column view whose target path is the shown entry's href, so a saved layout restores it. Opening a rule replaces the entry in place, docked or floating; with no Rulebook open, it opens floating.
3. **Breadcrumbs are in memory**, not saved with the layout. A restored Rulebook starts a new trail at its entry.
4. **An "outside" link** is any open not from a link inside the Rulebook's own entry: document links, Rules and Homebrews results, What links here, link previews' panels, the top menu, a drop. Following a link already in the trail cuts the trail back to it instead of repeating it. Clicking a crumb also cuts the trail there.
5. **The favorite key is `rules:<entry id>`**, without rank or value. It goes in the session's favorites list, so it is per session like every favorite.
6. **What links here** stays in the actions menu; its results open in the Rulebook as outside opens.
7. **Floating size:** 640 × 560 px, wider than the Card Grid's 350 px for tables. Docked, it resizes like any column and the entry fills its width.
8. **The condensed view does not change**, in documents or link previews.
9. Rule entries already in a saved Card Grid stay there; nothing is migrated.
