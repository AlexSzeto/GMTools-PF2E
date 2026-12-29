---
version: 1
id: 'parchment-theme-colors'
boardId: 'features'
status: 'planned'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-29T23:55:00Z'
modified: '2026-12-29T23:55:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a1'
metadata:
  feature: 'parchment-theme'
---

# Parchment Theme Colors

## Goal

The editor uses the old editor's palette: dark-brown controls and headers on light parchment, with the old hover and pressed shades, while every size and spacing stays as it is.

## Notes

- This story also sets up how the app theme is defined (Alex's open question on the feature card), since the fonts and background stories build on it.

## Research

Researched 2026-12-29 at `1433962`.

- Old palette (`pf2e.css`, `components.css`, `layout.css`): primary `#472c2c` (buttons, header bar, table heads, code), hover `#664e47`, pressed `#351a1a`, white text on them; parchment tones `#eccf9e` (collapsible headings), `#f5e1bf` (blockquotes), table rows `#f5e6cd` / `#f4eae2`; borders `rgb(118,118,118)` and `rgba(71,44,44,0.5)`; plain links black on `rgba(255,255,255,0.5)`.
- Current themes: `themes.light` / `themes.dark` in `public/js/custom-ui/theme.mjs` (light colours from line 881, dark from 993), chosen by the `theme` cookie or the browser's dark-mode preference. The workspace is seen in dark mode today.
- app-ui hard-codes 14 hex colours in 3 files; everything else reads theme tokens.
- `success`, `warning`, `danger` and the drop-area highlight (`dropAreaBorder`) carry meaning and have no counterpart in the old palette.

## Open Questions

1. **Where the theme is defined** — a new theme object in the custom-ui shape (in app-ui, or added to custom-ui's `themes`), set as `currentTheme.value`; or a separate project theming system that app-ui reads instead.
2. **Light and dark** — the parchment theme replaces both light and dark; or it is added beside them as a third choice; or there is a dark parchment variant too.
3. **Player display** — the players' screen (`/player`) takes the parchment theme too, or stays as it is (it mostly shows full-screen images).
