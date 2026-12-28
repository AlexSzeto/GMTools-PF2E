---
version: 1
id: 'title-to-tooltips'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-27T20:40:00Z'
modified: '2026-12-28T20:11:17.161Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
---

# Title Attributes to Hover Tooltips

## Goal

No element in the app shows a native browser `title` tooltip. Every piece of hover text is a custom-ui hover tooltip, so they all look and behave the same (including the touch fix), and a test stops new `title` attributes from coming back.

## Tasks

### Phase 1 — custom-ui

- [x] Complete initial implementation
  - `public/js/custom-ui/overlays/tooltip.mjs`: add exports `tooltipHandlers(ctx, text)` (returns `{ onMouseEnter, onMouseLeave }` that call `ctx.show(text, e.clientX, e.clientY, e.currentTarget)` and `ctx.hide()`, or `{}` when `ctx` or `text` is missing) and `useTooltipHandlers(text)` (the same, reading `TooltipContext`).
  - `public/js/custom-ui/io/button.mjs`: `title` no longer reaches the DOM. The hover text is `tooltip ?? title`, so an existing `tooltip` wins; `title` is kept as a deprecated alias so callers do not break.
  - `Button`: an icon-only button with tooltip text gets `aria-label` set to that text (a caller's own `aria-label`, passed through `...rest`, still wins), so removing `title` does not remove its accessible name.
  - Field buttons pass `tooltip=${x.tooltip ?? x.title}` and no `title`: `io/input.mjs`, `io/select.mjs`, `io/multi-select.mjs`, `io/textarea.mjs`, `io/content-editable-pill-input.mjs` (`buttonProps` and `secondaryButtonProps`).
  - `Button` call sites use `tooltip=` instead of `title=`: `nav/button-group.mjs`, `msg/log-view.mjs`, `overlays/search-select.mjs`, `overlays/list-select.mjs` (two), `layout/markdown/renderers.mjs`, `media/audio-player.mjs` (two).
  - `io/pill.mjs`: the slot token span, the icon button and the dismiss button use `tooltipHandlers` instead of `title`.
  - Tests: `useTooltipHandlers` shows the text after the 600 ms delay and hides on mouseleave; a `Button` with `title="X"` renders no `title` attribute and shows "X" as a tooltip; with both `title` and `tooltip`, the tooltip text is shown.
  - Docs: `docs/components.md` Button `title` row and the `buttonProps` description say `title` is an alias of `tooltip`; the Tooltip section lists the two helpers.

### Phase 2 — app-ui and the player page

- [x] Complete initial implementation
  - Every `title=` in `public/js/app-ui/**` that is hover text becomes a tooltip: `tooltip=` on `Button`, `tooltip:` instead of `title:` in `buttonProps`, and `useTooltipHandlers` / `tooltipHandlers` on plain elements. Where an element already has a custom-ui tooltip, the `title` is removed.
  - `title` props that are headings (`Modal`, `Dialog`, `ListSelectModal`, `SearchSelectModal`, `DynamicListItem`, panel registry titles, card-editor section titles) are unchanged.
  - `public/js/player.mjs`: wrap the player page in `TooltipProvider`, so its one hover text keeps working.
  - `public/js/app-ui/result-list.mjs`: `ResultItem` takes `tooltip` (its callers pass `tooltip=` instead of `title=`).
  - New `public/js/app-ui/tooltip-target.mjs`: `TooltipTarget` (`as`, `tooltip`, `...rest`) for hover text inside Markdown renderer functions, where a hook cannot be called.
  - `public/js/app-ui/cards/card-editor.mjs`: the local `Rows` component's heading prop is renamed `title` → `heading` (its three call sites: Strikes, Abilities, Spellcasting), so no `title=` remains that is not hover text.
  - New `public/js/app-ui/expect-tooltip.test-helper.mjs`: `expectTooltip(el, text)` hovers and waits for the tooltip box; used by `documents/document-types-ui.test.mjs`, `documents/document-links.test.mjs`, `images/images-panel.test.mjs`, `image-generation/generation-panel.test.mjs`, `sound/sound-panel.test.mjs`.
  - Existing tests that look for `title` attributes are updated to check the tooltip text instead.

### Phase 3 — a test that disallows `title`

- [x] Complete initial implementation
  - New `public/js/no-title-attributes.test.mjs` (client project) scans every non-test `.mjs` under `public/js/` and fails, naming file and line, on:
    - a `title=` attribute in an `html` template on any tag, except components in an allowlist whose `title` prop is a heading;
    - `setAttribute('title'` and `.title =` on DOM elements.
  - The allowlist lives in the test (`Modal`, `Dialog`, `TextPromptDialog`, `ListSelectModal`, `SearchSelectModal`, `DynamicListItem`, `WorkspaceLink`), with a comment saying a component goes on it only when its `title` is a heading or the title of the column it opens, never hover text.
  - `.claude/rules/client.md` GM Tools editor rules gain a "No `title` attributes" line.

## Implementation Details

**Decision (Alex, 2026-12-27): custom-ui is included**, overriding the frozen-library rule for this ticket. Keep the changes as small and backwards compatible as possible: `title` on `Button` and in `buttonProps` still works but now gives a hover tooltip.

**When both exist, the custom-ui tooltip wins.** In `Button` that is `tooltip ?? title`; at app-ui sites with both, the `title` is deleted.

**Heading titles are not hover text.** Many components take a `title` prop that renders a visible heading (a modal header, a list item header). Those stay, and the test's allowlist names them.

**What the test cannot see.** A static scan cannot follow a `title` inside spread props (`...${{ title }}`) or a `title:` key in an object passed to some other component. Phase 1 makes `Button` and the field `buttonProps` render no native title, which covers the common object cases.

**Accessible names.** A native `title` doubled as the accessible name of icon-only buttons. Hover tooltips are not read by screen readers, so `Button` sets `aria-label` from the tooltip text when it has no visible text. Tests that found buttons by `[title=…]` find them by `[aria-label=…]` instead.

**Touch.** Hover tooltips are suppressed after touch input (`touch-tooltips-stick-open`), so on a touch screen this text no longer appears at all, where a native title could appear on long-press in some browsers.
