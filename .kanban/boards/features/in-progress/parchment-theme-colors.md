---
version: 1
id: 'parchment-theme-colors'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-29T23:55:00Z'
modified: '2026-12-30T00:06:52.786Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0V'
metadata:
  feature: 'parchment-theme'
---

# Parchment Theme Colors

## Goal

A third theme, Parchment, sits beside Light and Dark and uses the old editor's palette: dark-brown controls and headers on light parchment, with the old hover and pressed shades, while every size and spacing stays as it is.

## Tasks

### Phase 1 — The Parchment theme, chosen in Settings

- [x] Complete initial implementation
  - `public/js/custom-ui/theme.mjs` (additive): `registerTheme(name, theme)` adds a theme to `themes` and switches to it when the `theme` cookie names it; `getDefaultTheme` no longer overwrites a saved theme name it does not know yet.
  - New `public/js/app-ui/theme/parchment-theme.mjs`: `parchmentTheme` is `themes.light` with `colors` and `typography` replaced (sizes, spacing, radii and shadows are the light theme's), registered as `parchment`; `THEME_CHOICES` lists Light, Dark, Parchment. Imported first by `public/js/app.mjs` and `public/js/player.mjs`.
  - New `public/js/app-ui/theme/theme-settings.mjs` (`ThemeSettings`): Settings › Appearance › **Theme** (`builtins.mjs`'s `SettingsPanel`), which calls `setTheme`.
  - `public/js/app-ui/workspace/columns.mjs` (`frameClass`): a docked panel takes the optional `colors.background.panel`; a floating one keeps `card`.
  - Markdown (custom-ui `layout/markdown/renderers.mjs`, additive, each falling back to today's look): `colors.text.heading`, `colors.markdown.quote`, `.tableHead`, `.tableStripe`, `.code`.
  - Tests: `custom-ui/theme.test.mjs` (registering, cookie, the optional tokens on headings, quotes, table heads, stripes and code, and their absence in Light); `app-ui/theme/parchment-theme.test.mjs` (registered beside light and dark, every light token present, light sizes kept, Settings switches and saves); `workspace/top-menu.test.mjs` lists the Appearance section.
- [x] Readable selected option in Parchment dropdowns
  - Alex (2026-12-30): "the selected item of a drop-down list is black text on dark brown background. Either lighten it to match the normal button colors, or inverse the font color so it is white on dark brown, whichever version feels the most consistent with the rest of the theme design."
  - Chosen: white on dark brown. It is how Parchment already draws every "chosen" thing on dark brown (primary buttons, markdown table heads and inline code, the navigation menu's active item), and it keeps the selected row clearly apart from the light translucent hover rows.
  - custom-ui `io/select.mjs` (additive): the selected option row's text takes the optional `colors.select.selectedText` (else the row's normal text colour, as now); while the pointer is over the selected row (which then shows the hover background) its text goes back to the normal colour.
  - `public/js/app-ui/theme/parchment-theme.mjs`: `colors.select.selectedText` is `#ffffff`.
  - Checked for the same problem: MultiSelect (checkbox rows), the autocomplete match mark and the navigation menu already put `primary.text` on `primary.background`; the sidebar's open rows and the context menu use translucent backgrounds with dark text.
  - Tests: `custom-ui/theme.test.mjs` (with the token the selected option is white, hovering it brings back the normal text; Light is unchanged); `docs/components.md` token table.

## Implementation Details

**Decisions (Alex, 2026-12-29).** Extend custom-ui's theme rather than build a project theming system (app-ui already reads custom-ui's theme in about 340 places, and custom-ui's controls only read it). Parchment is a third theme beside Light and Dark. The choice is per browser (custom-ui's `theme` cookie).

**Palette** (from the old editor's `pf2e.css`, `components.css`, `layout.css`): primary `#472c2c`, hover `#664e47`, pressed `#351a1a`; quotes `#f5e1bf` with a `rgba(71,44,44,0.5)` border; table heads brown with white text, stripes from `#f5e6cd`; inline code brown with white text. Success, warning, danger keep the light theme's colours.

**Panels like the old documents.** The old editor drew documents straight on the parchment with no fill, and modals white. So docked panels are `rgba(253, 248, 236, 0.35)` (the parchment shows through), while menus, popovers, floating panels and modals stay opaque cream so nothing behind them shows through their text.

**Light theme.** Works out of the box (checked on 3293).
