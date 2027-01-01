// The parchment theme: the old DM tools' look (dark-brown controls on a tiled
// parchment page, a condensed body font and a Pathfinder-style title font),
// registered beside custom-ui's light and dark themes. It is the light theme
// with colours and fonts replaced, so every size, spacing, radius and shadow
// is the light theme's and layouts do not move. This module also sets the
// monospace font GMTools uses in Light and Dark.
import { registerTheme, themes } from '../../custom-ui/theme.mjs'

/** The tiled page image, from the old DM tools. */
export const PARCHMENT_IMAGE = '/images/theme/parchment-background.jpg'

/** The old DM tools' brown, its hover and pressed shades. */
const BROWN = '#472c2c'
const BROWN_HOVER = '#664e47'
const BROWN_ACTIVE = '#351a1a'

const light = themes.light.colors

/** Colours: the light theme's, with the old DM tools' palette over them. */
export const parchmentColors = {
  ...light,
  primary: {
    ...light.primary,
    background: BROWN,
    hover: BROWN_HOVER,
    active: BROWN_ACTIVE,
    focus: 'rgba(71, 44, 44, 0.5)',
    highlight: '#a0522d',
    backgroundLight: '#f5e1bf',
    border: '#c9a77a',
    text: '#ffffff',
  },
  secondary: {
    ...light.secondary,
    background: '#8c7a6b',
    hover: '#73604f',
    active: '#5a4a3c',
    focus: 'rgba(140, 122, 107, 0.5)',
    highlight: '#c9b79c',
    backgroundLight: '#efe3cc',
    border: '#c9b79c',
    text: '#ffffff',
  },
  background: {
    ...light.background,
    // The page under the tile, shown while it loads.
    page: '#e8d5ae',
    pageImage: `url(${PARCHMENT_IMAGE})`,
    // A docked panel: the parchment shows through, as documents and cards
    // sat on the old tools' page. Popovers, menus and modals stay opaque.
    panel: 'rgba(253, 248, 236, 0.35)',
    primary: '#fdf8ec',
    secondary: '#f3e6cc',
    tertiary: 'rgba(71, 44, 44, 0.12)',
    elevated: '#e3cfa8',
    card: '#fbf3e2',
    hover: 'rgba(71, 44, 44, 0.08)',
    disabled: '#e6dccb',
  },
  border: {
    ...light.border,
    primary: '#b89c74',
    secondary: 'rgba(71, 44, 44, 0.3)',
    focus: '#a0522d',
    highlight: BROWN,
  },
  text: {
    ...light.text,
    primary: '#2b1d1d',
    secondary: '#5a4038',
    muted: '#8a7462',
    placeholder: '#a8927c',
    disabled: '#a59585',
    inverse: '#ffffff',
    heading: BROWN,
  },
  overlay: {
    ...light.overlay,
    glass: 'rgba(251, 243, 226, 0.8)',
  },
  focus: {
    ...light.focus,
    shadowPrimary: 'rgba(71, 44, 44, 0.25)',
  },
  scrollbar: {
    track: 'rgba(71, 44, 44, 0.08)',
    thumb: 'rgba(71, 44, 44, 0.35)',
    thumbHover: 'rgba(71, 44, 44, 0.5)',
  },
  spinner: { color: BROWN_HOVER },
  meter: { ...light.meter, track: '#e6d6b8', tick: BROWN },
  // Documents: the old tools' quotes, table heads and stripes, and inline code.
  // A dropdown's chosen option: white on the dark-brown highlight.
  select: { selectedText: '#ffffff' },
  markdown: {
    quote: {
      background: '#f5e1bf',
      border: 'rgba(71, 44, 44, 0.5)',
      text: BROWN,
      fontFamily: '"Crimson Pro", serif',
    },
    tableHead: { background: BROWN, text: '#ffffff' },
    tableStripe: 'rgba(245, 230, 205, 0.7)',
    code: { background: BROWN, text: '#ffffff' },
  },
}

/** GMTools' monospace font in Light and Dark (custom-ui's default is Courier New). */
export const LIGHT_DARK_MONOSPACE =
  '"Google Sans Code", "Courier New", Courier, monospace'

/** Parchment's monospace font. */
export const PARCHMENT_MONOSPACE =
  '"Source Code Pro", "Courier New", Courier, monospace'

// Light and Dark are custom-ui's; the app gives them its monospace font here,
// before anything renders, rather than editing the shared default.
for (const name of ['light', 'dark']) {
  themes[name].monotype = {
    ...themes[name].monotype,
    fontFamily: LIGHT_DARK_MONOSPACE,
  }
}

/** The parchment theme: the light theme's sizes with the old look. */
export const parchmentTheme = {
  ...themes.light,
  typography: {
    ...themes.light.typography,
    fontFamily: '"Barlow Condensed", "Figtree", sans-serif',
    headingFontFamily: '"Cinzel", "Barlow Condensed", serif',
  },
  monotype: { ...themes.light.monotype, fontFamily: PARCHMENT_MONOSPACE },
  colors: parchmentColors,
  // Links are the text's brown, so they get a dotted underline at rest
  // (`linkUnderline` in workspace/workspace-link.mjs).
  linkUnderline: 'dotted',
}

registerTheme('parchment', parchmentTheme)

/** The themes Settings offers, in order. */
export const THEME_CHOICES = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'parchment', label: 'Parchment' },
]
