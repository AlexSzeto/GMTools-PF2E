---
version: 1
id: 'parchment-theme'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-29T23:55:00Z'
modified: '2026-12-29T23:55:00Z'
completedAt: null
labels: ['feature']
attachments: []
order: 'a0'
---

# Parchment Theme

## Goal

The GM Tools editor looks like the old DM tools again: the old editor's fonts, its dark-brown and parchment colours, and the tiled parchment background. Sizes stay as they are, so layouts barely move.

## Stories

- [ ] `parchment-theme-colors.md` — Parchment Theme Colors
- [ ] `old-editor-fonts.md` — Old Editor Fonts
- [ ] `parchment-background.md` — Parchment Background
- [ ] `sidebar-open-row-gap.md` — Sidebar Open Row Gap
- [ ] `remaster-checkbox-divider-spacing.md` — Remaster Checkbox and Divider Spacing
- [ ] `monospace-fonts.md` — Monospace Fonts
- [ ] `settings-spacing.md` — Settings Spacing

## Tickets

## Notes

- From Alex: "Start a new feature branch for theming the app, based on the old editor. This means: Font Swaps, color changes, and a reintroduction of the parchment tiled background. An open question is whether this should be done through modifications/additions to the custom-ui theming system, or if the project had deviated enough that a new project specific theming system is necessary. The theme should use existing sizing whenever possible so layouts are minimally affected."
- Branched from `main` at 1433962, after Shortcuts Fast Follow (PR #23) merged.
- The old editor is `AlexSzeto/pf2e-remaster-dm-tools` (local copy at `/mnt/ai/pf2e-remaster-dm-tools`, commit d88d029); its theme is `src/static/css/pf2e.css`, `components.css` and `layout.css`.
- **Theming system question** (Alex's open question). Facts gathered 2026-12-29:
  - custom-ui's theme (`public/js/custom-ui/theme.mjs`) is one object shape (`spacing`, `typography`, `monotype`, `shadow`, `glass`, `colors`, `border`) with two instances, `themes.light` and `themes.dark`, in a `currentTheme` store whose `value` can be set to any object of that shape. Every custom-ui component reads it.
  - app-ui reads it too: about 340 `currentTheme.value` / `theme.colors` reads, against 14 hard-coded hex colours in 3 files and 3 literal font families (`player-screen.mjs`, `turn-order.mjs`, `music-preview.mjs`).
  - The shape has one font (`typography.fontFamily`, plus `monotype`) and a flat page colour (`colors.background.page`, used by `Page` and `full-panel-host.mjs`); it has no heading font and no background image.
  - custom-ui changes must stay additive (`.claude/rules/client.md`).
- **Font licences** (read from the font files' name tables): Crimson Pro is SIL OFL 1.1 (free to ship). FF Good Pro Cond is © FontShop International (commercial). Taroca is © 2005 Jess Latham / Blue Vinyl Fonts (commercial). PF2E Actions is already in `public/fonts/pf2e-actions`. GMTools-PF2E is a public repository.
- The parchment tile is `src/static/images/parchment-background.jpg` in the old editor (2318×3216, 79 KB), Alex's own asset already published in that public repo.
- **Alex's answers (2026-12-29):** extend custom-ui's theme; Parchment is a third theme beside Light and Dark; the players' screen gets a parchment base instead of black, without the old encounter fade; panels are themed like the old editor's documents on parchment (an experiment for review). Fonts: "Use the commercial fonts for now while I search for replacements on Google Fonts … Do not push or deliberately git ignore the commercial font files while they are in place." **Replaced (2026-12-29):** Cinzel Black and Barlow Condensed, both SIL OFL 1.1, hosted in `public/fonts/`; the commercial files were removed and, at Alex's request, the branch history was rewritten so no commit holds them (old commits backed up in `/mnt/ai/scratch/parchment-theme-before-history-rewrite-20261229-161543/`).
