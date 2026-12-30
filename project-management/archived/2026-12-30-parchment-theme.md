# Parchment Theme

Completed 2026-12-30 · branch `parchment-theme`

## Goal

The GM Tools editor can look like the old DM tools again. A third theme, **Parchment**, sits beside Light and Dark in Settings › Appearance › Theme. It brings back the old editor's dark-brown and cream palette, a condensed interface font with a Pathfinder-style heading font, and the tiled parchment background, all at the light theme's sizes so layouts barely move. The players' screen sits on the parchment in every theme. The branch also carries small polish found during review: sidebar, Rules search, column dividers, dropdowns, monospace fonts and Settings spacing.

## What shipped

- **Story** — Parchment Theme Colors: Parchment registered beside Light and Dark with the old palette (`#472c2c` controls, cream surfaces, brown headings, framed quotes, brown table heads and inline code) and see-through docked panels; a dropdown's chosen option is white on dark brown.
- **Story** — Old Editor Fonts: Barlow Condensed for the interface (regular text drawn at weight 500 as an experiment), Cinzel Black for headings, Crimson Pro for quotes, all SIL OFL 1.1 and hosted in `public/fonts/`.
- **Story** — Parchment Background: the parchment tile under the workspace in Parchment, under the players' screen in every theme, and under the Visuals panel's miniature of that screen.
- **Story** — Sidebar Open Row Gap: a 1px gap between documents sidebar rows, so adjacent open-document highlights stay separate.
- **Story** — Remaster Checkbox and Divider Spacing: Rules search's Remaster only filter became a checkbox centred on the Kind field; column and row dividers became a 4px bar with 2px margins.
- **Story** — Monospace Fonts: Google Sans Code in Light and Dark and Source Code Pro in Parchment, instead of Courier New.
- **Story** — Settings Spacing: Settings' section headings got an 8px bottom margin, and the Image Generation rows a 4px gap.

## Notable decisions

### Theming system

- **custom-ui's theme was extended, not replaced.** app-ui already read custom-ui's theme in about 340 places, so a project theming system would have meant rewiring all of them. All custom-ui changes are additive:
  - `registerTheme(name, theme)` adds a theme beside light and dark. A saved `theme` cookie naming it switches to it when it registers, and `getDefaultTheme` keeps an unknown saved name instead of overwriting it.
  - Optional tokens, each falling back to the old look when absent: `typography.headingFontFamily`, `colors.text.heading`, `colors.background.pageImage` (tiled by `Page`), `colors.background.panel`, `colors.markdown.{quote, tableHead, tableStripe, code}` and `colors.select.selectedText`. They are listed in `docs/components.md`.
- **Parchment is `themes.light` with colours and fonts replaced**, so spacing, radii, control sizes, shadows and font sizes are identical. A test checks every light token exists in Parchment and that the sizes match.
- **The choice is per browser** (custom-ui's `theme` cookie), made in Settings › Appearance › Theme (`app-ui/theme/theme-settings.mjs`).
- `app-ui/theme/parchment-theme.mjs` is imported first by `app.mjs` and `player.mjs`. It also sets Light's and Dark's monospace font, so custom-ui's shared default (Courier New) is left as it is.

### Look

- **Panels are themed like the old documents.** The old editor drew documents straight on the parchment. So docked panels are 35% opaque cream (`background.panel`), while menus, popovers, floating panels and modals stay opaque so their text stays readable.
- **White on dark brown marks a chosen thing**, as in the old editor: primary buttons, table heads, inline code, the navigation menu's active item and now a dropdown's chosen option. Hovering the chosen option shows the light hover colour with normal text.
- **The players' screen uses the parchment in every theme** (`SCREEN_BACKGROUND` / `SCREEN_TEXT` in `player-screen.mjs`), with brown waiting text. The Visuals miniature shares them, with the tile scaled as on a 1920px-wide screen (`PARCHMENT_PREVIEW_SIZE`).
- **The old encounter overlay was not brought back.** The old players' screen faded its images to 20% opacity during initiative so the parchment showed through; there was no white layer. At Alex's request the new screen keeps its 70% black overlay.

### Fonts

- **No commercial font is in any commit.** The old editor's FF Good Pro Cond (FontShop) and Taroca (Blue Vinyl Fonts) were used locally while Alex chose replacements. Alex then had the branch history rewritten so no commit holds them before the branch was first pushed. A Taroca comparison later stayed an uncommitted change only.
- **Heading font:** Cinzel Black, chosen after live comparison against Uncial Antiqua, Cinzel Decorative Black, Cormorant SC Bold and Taroca through a temporary Settings picker, since removed. All the candidates share the same line box, so headings never moved.
- **Barlow Condensed is about 4–7% wider than FF Good Pro Cond** but far narrower than Figtree, with the light theme's line height. In the regular-weight experiment, the two regular (400) `@font-face` rules load the 500 files. Medium and regular therefore look the same, and switching back means pointing those two rules at the 400 files, which are still in the repo.
- **Every font is hosted locally** from Google Fonts' latin and latin-ext woff2 subsets, each folder with its `OFL.txt`, and declared in `public/css/fonts.css`. Fonts with one weight are declared so headings drawn at the theme's bold use them as they are, without a synthesised bold.

### Polish

- The divider spacing applies to both the column divider and the split-column row divider, since they are the same control turned sideways.
- The Settings heading margin is scoped to `[data-settings]`, so Statistics, which shares the section wrapper, is unchanged.

## Deferred / descoped

- **Barlow Condensed at 500 is still an experiment** for readability at low zoom. Alex has not yet said whether to keep it.
- **Panel see-through level (35%)** and **the sidebar and top bar look** (solid tan now; see-through or a dark-brown bar like the old header were the alternatives) were left for Alex's review; neither was changed.
- **AnyTale's monospace font:** the same change (Google Sans Code for Light and Dark, and for the glass theme if it uses a monospace font) was written as a ticket for AnyTale on Vision. It is outside this repository and was not done here.
