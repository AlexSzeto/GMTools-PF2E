---
version: 1
id: 'monospace-fonts'
boardId: 'features'
status: 'in-progress'
priority: 'low'
assignee: null
dueDate: null
created: '2026-12-30T03:05:37Z'
modified: '2026-12-30T03:05:37Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a0VVd'
metadata:
  feature: 'parchment-theme'
---

# Monospace Fonts

## Goal

Monospaced text (the document source editor, code in documents, history diffs, shortcut keys) uses Google Sans Code in the Light and Dark themes and Source Code Pro in Parchment, instead of Courier New.

## Tasks

### Phase 1 — Hosted monospace fonts

- [x] Complete initial implementation
  - Google Sans Code (weights 300–800) and Source Code Pro (200–900), both Google Fonts under the SIL Open Font License 1.1, as variable latin and latin-ext woff2 files in `public/fonts/google-sans-code/` and `public/fonts/source-code-pro/`, each with its `OFL.txt`, declared in `public/css/fonts.css`.
  - `public/js/app-ui/theme/parchment-theme.mjs`: the app sets Light's and Dark's `monotype.fontFamily` to `"Google Sans Code", "Courier New", Courier, monospace` (custom-ui's own default is left as it is), and Parchment's to `"Source Code Pro", "Courier New", Courier, monospace`. Monospace sizes (`monotype.fontSize`) are unchanged.
  - Tests in `public/js/app-ui/theme/parchment-theme.test.mjs`: Light and Dark use Google Sans Code, Parchment uses Source Code Pro, and the monotype sizes are the same as before.

## Implementation Details

Alex (2026-12-30): "replace the mono space fonts for light/dark theme with Google Sans Code, and on Parchment theme change it to Source Code Pro."

custom-ui is shared and its changes stay additive, so its default `monotype` (Courier New) is not edited; GMTools' theme module sets the monospace font for the themes it uses, the same way it registers Parchment.
