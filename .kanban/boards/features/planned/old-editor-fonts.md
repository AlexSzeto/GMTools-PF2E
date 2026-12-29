---
version: 1
id: 'old-editor-fonts'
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
order: 'a2'
metadata:
  feature: 'parchment-theme'
---

# Old Editor Fonts

## Goal

The editor uses the old editor's fonts — its title font for headings, its condensed font for the interface, and its serif for quoted text — at the sizes the app uses today, so text changes face but layouts barely move.

## Research

Researched 2026-12-29 at `1433962`.

- Old fonts (`pf2e.css`): **Taroca** for h1–h3; **FF Good Pro Cond** (regular, bold) for the body, buttons, inputs and h4–h6; **Crimson Pro** (regular, bold, italic) for blockquotes and code blocks; **PF2E Actions** for action icons (already in GMTools).
- Licences: Crimson Pro is SIL OFL 1.1. FF Good Pro Cond is a commercial FontShop International font; Taroca is a commercial Blue Vinyl Fonts font (© 2005 Jess Latham). GMTools-PF2E is public, so committing their files publishes them.
- GMTools today: Figtree (self-hosted in `public/fonts/figtree`, declared in `public/css/fonts.css`) through `typography.fontFamily` (43 reads); sizes `12/14/16px`. Headings use the same font as the body; the theme has no heading-font token.
- A condensed face at the same pixel size is narrower, so widths shrink a little and heights stay close; line height comes from the components, not the font.

## Open Questions

1. **Licensed fonts** — ship FF Good Pro Cond and Taroca in the public repo; keep them out of git and load them from the campaign or a local folder; or use free look-alikes.
2. **Heading font token** — an additive `typography.headingFontFamily` in the theme shape, read by headings (custom-ui `H1`–`H3`, `RowTitle`, document headings); or headings keep the body font.
