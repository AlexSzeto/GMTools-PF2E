# Release 5 (Combat): workspace changes

Completed 2026-12-28 · branch `release-5-redesign`

Release 5 shipped four features on one branch, each with its own summary: [reference cards](2026-12-28-reference-cards.md), [player management](2026-12-28-player-management.md), [the initiative tracker](2026-12-28-initiative-tracker.md) and [the rules reference](2026-12-28-rules-reference.md). This summary holds the workspace-wide changes that shipped with them and belong to none of the four.

## Goal

The workspace follows the current UI rules everywhere: dialogs are modals at a common minimum width, hover text is the app's own tooltip, the documents list can get out of the way, and the top menu groups its panels into five items.

## What shipped

- **Story** — Two-tier top menu: Shortcuts, Settings, **Assets** (Images, Audio), **Reference** (Search, Rulebook, Card grid, New document…, New homebrew…) and **Table** (Visuals, Mixer, Initiative, Party). Shortcuts and Settings became modals, Rules and Homebrews became **Search**, Player display's panel became **Visuals**, and the DCs panel was removed.
- **Polish** — Collapse the documents list: a button at its top right shrinks it to a strip and back, remembered in `localStorage`.
- **Polish** — New document follows the current UI rules: a small modal instead of a floating panel.
- **Polish** — Modals are at least 560px wide (or the window less 16px a side).
- **Polish** — Modal action rows sit apart from the content.
- **Polish** — Title attributes to hover tooltips: no native `title` tooltips anywhere, enforced by a test.
- **Defect** — Touch tooltips stick open: a tap no longer leaves a tooltip open.

## Notable decisions

- **The top menu is one list.** `TOP_MENU` in `public/js/app-ui/workspace/menu-layout.mjs` holds the order, group names and item labels, so a rename is one edit. Features still register their own entries; an entry the list does not place shows as its own button, so nothing registered is lost. Groups open their items in the context menu under the button.
- **Shortcuts and Settings are modals**, as every registry panel now is. The floating and full-sized panel kinds remain supported but nothing built in uses them.
- **Removed panels in saved layouts** are skipped silently (`RETIRED_KINDS` in `session-store.mjs`, holding `dcs`).
- **The modal minimum width** is set by the app (`setModalMinWidth`), not by changing custom-ui, which takes additive changes only. CSS `min-width` beats a narrower `width`.
- **custom-ui was changed for tooltips** by Alex's decision of 2026-12-27, overriding the frozen-library rule for that ticket, as small and backward-compatible as possible: `title` on `Button` and in `buttonProps` still works but renders a custom tooltip, and an icon-only button takes its `aria-label` from the tooltip. Headings passed as `title` props are allowed by the test's list.
- **The touch fix** (ported from AnyTale) records the last pointer type in the capture phase and skips the hover show after a touch.

## Deferred / descoped

Nothing deferred.
