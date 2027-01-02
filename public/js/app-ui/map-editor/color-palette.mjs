/**
 * The colour field of Import / Manage Tiles and Props: a click opens the
 * filament palette, a searchable grid of the palette's colours anchored
 * under the field, and its context menu's **Custom Color...** opens the
 * browser's own colour picker for a colour outside the palette. A pick is
 * the palette colour itself: Floors tiles are drawn `BRIGHT_LIGHTNESS`
 * points lighter wherever they are shown (`drawnColor`), whatever was picked.
 *
 * The palette is an `AnchoredPopup` (anchored-popup.mjs): it sits over the
 * import window, and Escape or a click outside closes only the palette.
 */
import { html } from 'htm/preact'
import { useContext, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import {
  TooltipContext,
  tooltipHandlers,
} from '../../custom-ui/overlays/tooltip.mjs'
import { log } from '../../custom-ui/logger.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { scrollingList } from '../scroll-list.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { SearchInput } from '../search-input.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { AnchoredPopup } from './anchored-popup.mjs'

/** Swatches in a row of the palette. */
export const PALETTE_COLUMNS = 8

/** A swatch's side, in pixels. */
export const SWATCH_PX = 20

/** The space between swatches, in pixels. */
export const SWATCH_GAP_PX = 2

/** Rows shown before the swatches scroll (82 colours fit in 11). */
const ROWS_SHOWN = 12

/** `#rrggbb`, lowercase, or '' for anything else. */
export function normalHex(color) {
  const text = String(color ?? '')
    .trim()
    .toLowerCase()
  return /^#[0-9a-f]{6}$/.test(text) ? text : ''
}

/** Whether two colours are the same RGB, whatever their case. */
export function sameHex(a, b) {
  const left = normalHex(a)
  return Boolean(left) && left === normalHex(b)
}

/**
 * How many points of HSL lightness a Floors tile is drawn lighter: 20 (it
 * was 10 for a while in the height-shading trial, 2027-01-01).
 */
export const BRIGHT_LIGHTNESS = 20

/**
 * The HSL lightness after a step of `amount` (−1 to 1) from `l` (0 to 1),
 * tapered so a light colour is lifted less and a dark one darkened less
 * (Alex, 2027-01-02): a lift is at full strength up to mid lightness and
 * then in proportion to the room left, none at white; a darkening mirrors
 * it towards black. Keeping HSL saturation while lifting a light colour the
 * full amount left it almost white (rgb 218, 198, 164 went to 247, 243, 237).
 *
 * @param {number} l
 * @param {number} amount
 * @returns {number}
 */
export function lightnessStep(l, amount) {
  const room = amount > 0 ? 2 * (1 - l) : 2 * l
  return Math.min(1, Math.max(0, l + amount * Math.min(1, Math.max(0, room))))
}

/**
 * `hex` with `BRIGHT_LIGHTNESS` more points of HSL lightness, tapered near
 * white (`lightnessStep`), hue and saturation kept.
 */
export function brighten(hex, points = BRIGHT_LIGHTNESS) {
  const color = normalHex(hex)
  if (!color) return ''
  const [r, g, b] = [1, 3, 5].map(
    (i) => parseInt(color.slice(i, i + 2), 16) / 255,
  )
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  let h = 0
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h *= 60
    if (h < 0) h += 360
  }
  const light = lightnessStep(l, points / 100)
  const c = (1 - Math.abs(2 * light - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = light - c / 2
  const [r1, g1, b1] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x]
  const byte = (v) =>
    Math.round(Math.min(1, Math.max(0, v + m)) * 255)
      .toString(16)
      .padStart(2, '0')
  return `#${byte(r1)}${byte(g1)}${byte(b1)}`
}

/**
 * Whether `tile` is in the Floors category (Alex, 2027-01-01): drawn
 * bright and never height shaded. Categories are typed by hand, so case
 * and spaces around the word do not matter.
 *
 * @param {{ category?: string }|null|undefined} tile
 * @returns {boolean}
 */
export function isFloorsTile(tile) {
  return tile?.category?.trim().toLowerCase() === 'floors'
}

/**
 * A tile's or prop's info with its stored colour read as its base colour:
 * `colors[0]` is the palette colour when `paletteColors[0]` holds a valid
 * one (a colour stored brightened, when the palette had a Bright option,
 * comes back plain), and a saved Bright flag is dropped (Alex, 2027-01-01).
 * A custom colour (no `paletteColors`) is left as it is.
 *
 * @param {object} info
 * @returns {object}
 */
export function withBaseColor(info) {
  const palette = info?.paletteColors?.[0]
  if (!palette) return info
  const hex = normalHex(palette.hex)
  if (!hex) return info
  if (sameHex(hex, info.colors?.[0]) && !palette.bright) return info
  return {
    ...info,
    colors: [hex, ...(info.colors ?? []).slice(1)],
    paletteColors: [
      { ...palette, hex, bright: false },
      ...info.paletteColors.slice(1),
    ],
  }
}

/**
 * The colour a tile is drawn in: a Floors tile `BRIGHT_LIGHTNESS` points
 * lighter than its colour, any other tile its colour (Alex, 2027-01-01).
 * Props are drawn in their own colour and do not use this.
 *
 * @param {{ category?: string, colors?: string[] }} tile
 * @param {string} [fallback] - The colour of a tile with none
 * @returns {string}
 */
export function drawnColor(tile, fallback = '#8c8c8c') {
  const color = tile?.colors?.[0] || fallback
  return isFloorsTile(tile) ? brighten(color) || color : color
}

/** `tile` with its first colour as drawn (`drawnColor`), for pictures only. */
export function withDrawnColor(tile) {
  if (!tile) return tile
  const color = drawnColor(tile)
  if (color === tile.colors?.[0]) return tile
  return { ...tile, colors: [color, ...(tile.colors ?? []).slice(1)] }
}

/** The tooltip of a swatch: "<label> · <hex>", with the hex it is drawn in. */
export function colorTip(color, hex = color.hex) {
  return `${color.label} · ${normalHex(hex).toUpperCase()}`
}

/**
 * The palette colours whose label or hex holds `text` (case ignored, with
 * or without the `#`).
 */
export function filterPalette(colors, text) {
  const wanted = String(text ?? '')
    .trim()
    .toLowerCase()
  if (!wanted) return colors
  const bare = wanted.replace(/^#/, '')
  return colors.filter(
    (color) =>
      color.label.toLowerCase().includes(wanted) ||
      (bare && color.hex.toLowerCase().replace(/^#/, '').includes(bare)),
  )
}

function gridClass(theme) {
  const rows = ROWS_SHOWN * SWATCH_PX + (ROWS_SHOWN - 1) * SWATCH_GAP_PX
  return css`
    display: grid;
    grid-template-columns: repeat(${PALETTE_COLUMNS}, ${SWATCH_PX}px);
    grid-auto-rows: ${SWATCH_PX}px;
    gap: ${SWATCH_GAP_PX}px;
    max-height: min(50vh, ${rows}px);
    ${scrollingList(theme)}
    overscroll-behavior: contain;
    & > button {
      box-sizing: border-box;
      width: ${SWATCH_PX}px;
      height: ${SWATCH_PX}px;
      padding: 0;
      margin: 0;
      cursor: pointer;
      border: 1px solid ${theme.colors.secondary.border};
      border-radius: ${theme.border.radius.tiny};
    }
    & > button[aria-selected='true'] {
      border: 2px solid ${theme.colors.text.primary};
    }
  `
}

/**
 * The palette pop-up.
 *
 * @param {{
 *   anchor: Element|null,
 *   colors: { label: string, hex: string }[],
 *   value?: string,
 *   error?: string,
 *   onPick: (hex: string, palette: { hex: string, bright: boolean }) => void,
 *   onClose: () => void,
 * }} props - `anchor` is the field, or null while closed;
 *   `value` is the current colour, marked when a swatch is that colour.
 *   `onPick` hears the colour and the palette colour picked (`bright` is
 *   always false: the palette has no Bright option since 2027-01-01).
 */
export function ColorPalette({
  anchor,
  colors,
  value,
  error,
  onPick,
  onClose,
}) {
  const theme = currentTheme.value
  const tips = useContext(TooltipContext)
  const [text, setText] = useState('')
  const closeAndHide = () => {
    tips?.hide?.()
    onClose()
  }
  const shown = filterPalette(colors, text)
  const width =
    PALETTE_COLUMNS * SWATCH_PX + (PALETTE_COLUMNS - 1) * SWATCH_GAP_PX
  return html`<${AnchoredPopup}
    anchor=${anchor}
    onClose=${closeAndHide}
    width=${width}
    height=${260}
    onOpen=${() => setText('')}
    data-color-palette
  >
    <${SearchInput}
      size="small"
      widthScale="full"
      placeholder="search colors"
      aria-label="search colors"
      value=${text}
      autoFocus
      onInput=${(e) => setText(e.target.value)}
      onClear=${() => setText('')}
    />
    ${
      error
        ? html`<${ErrorPanel} error=${error} />`
        : shown.length
          ? html`<div
              class=${gridClass(theme)}
              role="listbox"
              aria-label="filament colors"
              data-palette-results
            >
              ${shown.map((color) => {
                const hex = normalHex(color.hex)
                return html`<button
                  type="button"
                  key=${`${color.label}${color.hex}`}
                  role="option"
                  aria-label=${colorTip(color, hex)}
                  aria-selected=${sameHex(hex, value) ? 'true' : 'false'}
                  data-swatch=${color.hex}
                  style=${{ background: hex }}
                  ...${tooltipHandlers(tips, colorTip(color, hex))}
                  onClick=${() => {
                    tips?.hide?.()
                    onPick(hex, { hex, bright: false })
                    onClose()
                  }}
                ></button>`
              })}
            </div>`
          : html`<span data-palette-empty>no colors match</span>`
    }
  <//>`
}

/**
 * The colour field: the current colour; a click opens the palette, and its
 * context menu's Custom Color... opens the browser's colour picker.
 *
 * @param {{
 *   value: string,
 *   colors?: { label: string, hex: string }[],
 *   error?: string,
 *   disabled?: boolean,
 *   label?: string,
 *   onChange: (hex: string, palette: { hex: string, bright: boolean }|null) => void,
 * }} props - `onChange` hears the colour and the palette colour it was
 *   picked as, or null for a custom colour; `label` names the field for
 *   screen readers
 */
export function ColorField({
  value,
  colors = [],
  error = '',
  disabled = false,
  label = 'colour',
  onChange,
}) {
  const [anchor, setAnchor] = useState(null)
  return html`
    <${Input}
      size="small"
      widthScale="compact"
      type="color"
      value=${value}
      aria-label=${label}
      disabled=${disabled}
      data-color-field
      onClick=${(e) => {
        // The palette, not the browser's picker (that is Custom Color...).
        e.preventDefault()
        setAnchor(e.currentTarget)
      }}
      onContextMenu=${(e) => {
        e.preventDefault()
        const input = e.currentTarget
        showContextMenu({
          x: e.clientX,
          y: e.clientY,
          items: [
            {
              id: 'custom-color',
              label: 'Custom Color...',
              icon: 'palette',
              run: () => {
                try {
                  input.showPicker?.()
                } catch (error) {
                  log(
                    'map-editor',
                    'warn',
                    `No colour picker: ${error.message}`,
                  )
                }
              },
            },
          ],
        })
      }}
      onChange=${(e) => onChange(e.target.value, null)}
    />
    <${ColorPalette}
      anchor=${anchor}
      colors=${colors}
      value=${value}
      error=${error}
      onPick=${onChange}
      onClose=${() => setAnchor(null)}
    />
  `
}
