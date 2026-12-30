// The parchment theme: the old DM tools' look (dark-brown controls on a tiled
// parchment page, its condensed body font and its Pathfinder title font),
// registered beside custom-ui's light and dark themes. It is the light theme
// with colours and fonts replaced, so every size, spacing, radius and shadow
// is the light theme's and layouts do not move.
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

// TEMPORARY: the heading font candidates, offered in Settings so Alex can
// compare them live. The list and its picker go once one is chosen.

/** The heading fonts on trial, in Settings' order. */
export const HEADING_FONT_CHOICES = [
  { value: '"Cormorant SC"', label: 'Cormorant SC Bold' },
  { value: '"Cinzel Decorative"', label: 'Cinzel Decorative Black' },
  { value: '"Cinzel"', label: 'Cinzel Black' },
  { value: '"Uncial Antiqua"', label: 'Uncial Antiqua' },
]

/** Where the browser keeps the picked heading font. */
export const HEADING_FONT_KEY = 'parchment-heading-font'

/** A heading font stack: the picked font, then the interface font. */
export function headingFontFamily(font) {
  return `${font}, "Barlow Condensed", serif`
}

/** The parchment theme: the light theme's sizes with the old look. */
export const parchmentTheme = {
  ...themes.light,
  typography: {
    ...themes.light.typography,
    fontFamily: '"Barlow Condensed", "Figtree", sans-serif',
    headingFontFamily: headingFontFamily('"Cormorant SC"'),
  },
  colors: parchmentColors,
}

registerTheme('parchment', parchmentTheme)

/**
 * Draws Parchment's headings in `font` (a `HEADING_FONT_CHOICES` value),
 * live when Parchment is showing, and keeps the choice for the next visit.
 *
 * @param {string} font
 * @param {Storage | undefined} storage
 */
export function setParchmentHeadingFont(
  font,
  storage = globalThis.localStorage,
) {
  if (!HEADING_FONT_CHOICES.some((choice) => choice.value === font)) return
  registerTheme('parchment', {
    ...parchmentTheme,
    typography: {
      ...parchmentTheme.typography,
      headingFontFamily: headingFontFamily(font),
    },
  })
  storage?.setItem(HEADING_FONT_KEY, font)
}

/** The heading font Parchment is using now. */
export function parchmentHeadingFont() {
  return themes.parchment.typography.headingFontFamily.split(', ')[0]
}

const savedHeadingFont = globalThis.localStorage?.getItem(HEADING_FONT_KEY)
if (savedHeadingFont) setParchmentHeadingFont(savedHeadingFont)

/** The themes Settings offers, in order. */
export const THEME_CHOICES = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'parchment', label: 'Parchment' },
]
