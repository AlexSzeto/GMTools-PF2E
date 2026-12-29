# Shortcuts Fast Follow

Completed 2026-12-29 · branch `shortcuts-fast-follow`

## Goal

Keyboard shortcuts for the things a GM reaches for mid-session, starting with a shortcut system that opens any top menu entry from a key combination set in Settings (the pilot is Search Documents on Ctrl+Shift+F). Panels now put the keyboard in their field when they open. The branch also carries the small fixes found along the way: Delete in the documents sidebar, tooltips that close with their element, and a gap between the sidebar's content and its scrollbar.

## What shipped

- **Story** — Menu Shortcuts: a key combination set in Settings › Keyboard Shortcuts opens a top menu entry; the menu shows each entry's combination beside it, and the Shortcuts modal lists them. Search Documents is bound to Ctrl+Shift+F by default.
- **Story** — Panel Open Focus: opening a panel, or asking for it again while open, focuses its field (Search Documents, Search Rules, the Images and Audio filters) or a modal's first text field, keeping any text with the caret at the end.
- **Story** — Sidebar Document Delete: right-clicking a document in the documents sidebar lists Delete last, after a divider, behind the same confirmation Edit Details uses.
- **Story** — Sidebar Scrollbar Gap: while the documents sidebar scrolls, its content (and each category's count) keeps 4px from the scrollbar.
- **Ticket** — Tooltip Outlives Its Anchor: a tooltip closes when the element it belongs to is removed or hidden, such as a panel closed by its own close button.

## Notable decisions

### Shortcuts

- **One spelling for a combination**, from `public/js/shared/key-combo.mjs` (shared, so the server validates with the same code): modifiers in the order Ctrl, Alt, Shift, then the key. Letters come from `event.code`, so Shift and the keyboard layout don't change them. The Mac Command key is not used.
- **Refusals:** a combination without Ctrl or Alt (it would fire while typing), the combinations Chrome keeps for itself (Ctrl+N, Ctrl+T, Ctrl+W, Ctrl+Tab and their Shift forms), and one already bound to another entry (409, naming that entry), so nothing is taken over silently.
- **Saved in `config.json`** as `shortcuts.menu` (menu entry id → combination), served by the new `server/features/shortcuts/` domain: `GET /api/shortcuts`, `PUT` and `DELETE /api/shortcuts/menu/:entry`. A config without the section gets the default from the schema; no migration.
- **Shortcuts fire wherever focus is**, editors included, since every one needs Ctrl or Alt; held-key repeats are ignored, and Settings' recorder takes keys first.
- Menu items are `white-space: nowrap`, so a shortcut beside a label widens the menu instead of wrapping the label.

### Focus

- **`state.focusRequest` is the only trigger** (`{ id, nonce, quiet? }`, set by `focusColumn`), so focus never moves while the GM types elsewhere unless something is opened. Each request is used once, so a panel that remounts later does not take focus back. A new floating panel sends a quiet request: focus, but no scroll-and-flash.
- **A field is marked** with `data-panel-focus` (`workspace/panel-focus.mjs`); a modal without a marked field focuses its first text field, waiting up to 2 s for fields that load late. Modals focus from the app-ui host, so custom-ui `Modal` is unchanged. A modal with only Selects (Settings) focuses nothing.
- Alex kept modals without text fields focusing nothing or a button for now, to see how it feels.

### Sidebar Delete

- **Only in the sidebar.** Document links inside documents share the same menu, and a Delete there would be one slip from following a link. `getLinkActions(target, { place })` passes the place to an action's `when`; the sidebar's links are `place="sidebar"`.
- `confirmDeleteDocument(state, path)` in `documents/document-details.mjs` is the one confirmation, shared with Edit Details.

### Tooltips (custom-ui, additive)

- `TooltipProvider` already closed a tooltip whose source element was removed, but only when the caller passed that element; `Button`, `Select` and `MultiSelect` did not. Now a `show()` with no source falls back to the element the pointer last entered (from the provider's capture-phase `pointerover`), the source is watched from `show()` rather than after the 600 ms delay, and a hidden source (`checkVisibility()`) counts as gone. `Button`, `Select` and `MultiSelect` also pass `e.currentTarget`. The summary was handed to Alex to check whether AnyTale needs the same fix.

### Sidebar scrollbar gap

- The list scrolls inside a plain element with a goober `css` class (a `styled()` ref is the Preact instance, not the node), measured by a `ResizeObserver` and after each render; the 4px (`spacing.small.padding`) is added only while it scrolls, so the layout without a scrollbar is unchanged.

## Deferred / descoped

- **Modals that focus a button or nothing** stay as built for Alex to try (Settings, and modals without text fields).
- Carried from Fast Follow, still open: Ultron lacks the heretic text model; 3290's config still names the Huihui model until it is picked in Settings; `docs/rules.md` names `/mnt/ai/gmtools-rules` while the configs use `/mnt/ai/gmtools-rules-full`; search options (match case, whole word, regex) are for later.
