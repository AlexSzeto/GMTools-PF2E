---
version: 1
id: 'old-editor-fonts'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-29T23:55:00Z'
modified: '2026-12-30T00:06:52.831Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VV'
metadata:
  feature: 'parchment-theme'
---

# Old Editor Fonts

## Goal

In the Parchment theme the editor uses the old editor's fonts — Taroca for headings, FF Good Pro Cond for the interface and Crimson Pro for quotes — at the sizes the app uses today, so text changes face but layouts barely move.

## Tasks

### Phase 1 — Fonts in the Parchment theme

- [x] Complete initial implementation
  - Copy the old editor's font files into `public/fonts/ff-good-pro-cond/`, `public/fonts/taroca/` and `public/fonts/crimson-pro/`, declared in `public/css/fonts.css`.
  - `parchmentTheme.typography.fontFamily` is `"FF Good Pro Cond", "Figtree", sans-serif`; `headingFontFamily` is `"Taroca", "FF Good Pro Cond", serif`; quotes use Crimson Pro (`colors.markdown.quote.fontFamily`).
  - custom-ui `themed-base.mjs` (additive): `H1`–`H3` take `typography.headingFontFamily` (else they inherit, as before) and `colors.text.heading` (else `text.primary`). Document headings 1–3 are these components, so they are Taroca too; 4–6 keep the body font in the heading colour.
  - Font sizes and weights are the light theme's (`12/14/16px`).
- [x] Swap in Alex's free replacements, hosted locally
  - Interface: Barlow Condensed (Google Fonts, SIL OFL 1.1) at 400, 500, 600 and 700 plus 400 italic, latin and latin-ext woff2 in `public/fonts/barlow-condensed/` with its `OFL.txt`.
  - Headings: Cinzel Black (900) in `public/fonts/cinzel/` with its `OFL.txt`.
  - `public/css/fonts.css` declares them; `parchmentTheme.typography.fontFamily` is `"Barlow Condensed", "Figtree", sans-serif` and `headingFontFamily` is `"Cinzel", "Barlow Condensed", serif`.
  - `public/fonts/ff-good-pro-cond/` and `public/fonts/taroca/` are removed.
- [x] Try Uncial Antiqua as the heading font
  - Uncial Antiqua (Google Fonts, SIL OFL 1.1, one weight) in `public/fonts/uncial-antiqua/` with its `OFL.txt`, declared in `public/css/fonts.css` for weights 400–900 so headings drawn at the theme's bold use it as is rather than a synthesised bold.
  - `headingFontFamily` is `"Uncial Antiqua", "Cinzel", "Barlow Condensed", serif`.
  - Cinzel Black stays in `public/fonts/cinzel/` until Alex picks one; the other is deleted then.
- [x] Try Cinzel Decorative Black as the heading font
  - Cinzel Decorative (Google Fonts, SIL OFL 1.1) in its Black (900) weight in `public/fonts/cinzel-decorative/` with its `OFL.txt`, declared in `public/css/fonts.css`.
  - `headingFontFamily` is `"Cinzel Decorative", "Cinzel", "Uncial Antiqua", "Barlow Condensed", serif`.
  - Cinzel Black and Uncial Antiqua stay in `public/fonts/` until Alex picks one of the three; the others are deleted then.
- [x] Try Cormorant SC Bold as the heading font
  - Cormorant SC (Google Fonts, SIL OFL 1.1) in its Bold (700) weight in `public/fonts/cormorant-sc/` with its `OFL.txt`, declared in `public/css/fonts.css`.
  - `headingFontFamily` is `"Cormorant SC", "Cinzel Decorative", "Cinzel", "Uncial Antiqua", "Barlow Condensed", serif`.
  - Cinzel Black, Cinzel Decorative Black and Uncial Antiqua stay in `public/fonts/` until Alex picks one of the four; the others are deleted then.
- [x] Temporary heading font picker in Settings
  - `public/js/app-ui/theme/parchment-theme.mjs`: `HEADING_FONT_CHOICES` lists the candidates (Cormorant SC Bold, Cinzel Decorative Black, Cinzel Black, Uncial Antiqua); `setParchmentHeadingFont(value)` re-registers the Parchment theme with that heading font (switching it live when Parchment is showing) and keeps the choice in `localStorage` (`parchment-heading-font`), read back on load. Cormorant SC stays the default.
  - `public/js/app-ui/theme/theme-settings.mjs`: while Parchment is the theme, Settings › Appearance shows a **Heading Font** select under Theme (`#settings-heading-font`).
  - Tests in `parchment-theme.test.mjs`: picking a heading font switches `currentTheme`'s heading font and stores it; the field only shows with Parchment.
  - Temporary: removed, with the fonts not chosen, once Alex picks. Alex (2026-12-30): "put all the font choices on a temporary dropdown select inside the settings modal, including Taroca, so I can compare the choices live". Taroca is commercial, so its option, declaration and file stay an uncommitted change in the working folder on Jarvis only.
- [x] Keep Cinzel Black as the heading font
  - Alex (2026-12-30): "We keep Cinzel Black. You can delete the rest of the fonts, commit, and push."
  - `public/fonts/cormorant-sc/`, `public/fonts/cinzel-decorative/` and `public/fonts/uncial-antiqua/` and their declarations in `public/css/fonts.css` are removed, and so is the temporary Heading Font picker (`HEADING_FONT_CHOICES`, `setParchmentHeadingFont` and the Settings field); `headingFontFamily` is `"Cinzel", "Barlow Condensed", serif` again.
  - The uncommitted Taroca comparison is removed from the working folder; no commit on the branch holds a commercial font.
- [x] Experiment: regular Barlow Condensed text at weight 500
  - Alex (2026-12-30): "as an experiment, change Barlow Condensed's regular font weight from 400 to 500, just to see if it improves readability at lower zooms."
  - `public/css/fonts.css`: the two regular (400, latin and latin-ext) Barlow Condensed faces load the 500 files, so all regular Parchment text draws at 500; medium (500) and bold (600, 700) are unchanged, and 400 italic stays. The 400 files stay in `public/fonts/barlow-condensed/`, so switching back is pointing the two faces at them again.

## Implementation Details

**Licences.** Crimson Pro is SIL OFL 1.1. FF Good Pro Cond (FontShop International) and Taroca (© 2005 Jess Latham, Blue Vinyl Fonts) are commercial. Alex (2026-12-29): use them for now while looking for Google Fonts replacements — Taroca matters most, as the Pathfinder title font, while FF Good Pro can become a similar narrow font. "Do not push or deliberately git ignore the commercial font files while they are in place": the files are committed on this branch, and the branch is not pushed until they are replaced.

**Replacements (Alex, 2026-12-29).** Taroca → Cinzel in its Black weight; FF Good Pro → Barlow Condensed; "Similar to Crimson pro, these fonts are preferrably hosted locally." All three fonts are now SIL OFL 1.1. Measured at 14px against FF Good Pro Cond, Barlow Condensed runs about 4% wider at 400 and 7% wider at 600 (still far narrower than Figtree), and its line height (17px) matches the light theme rather than FF Good's tight 14px. Cinzel Black is within 1% of Taroca's width.
