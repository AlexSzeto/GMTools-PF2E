/**
 * The colour field of Import / Manage Tiles and Props: a click opens the
 * filament palette, a searchable grid of the palette's colours anchored
 * under the field, and its context menu's **Custom Color...** opens the
 * browser's own colour picker for a colour outside the palette. Its Bright
 * box lifts every colour by `BRIGHT_LIGHTNESS` points of HSL lightness.
 *
 * The palette is an `AnchoredPopup` (anchored-popup.mjs): it sits over the
 * import window, and Escape or a click outside closes only the palette.
 */
import { html } from 'htm/preact'
import { useContext, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Checkbox } from '../../custom-ui/io/checkbox.mjs'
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
 * How many points of HSL lightness Bright adds: 20 (it was 10 for a while
 * in the height-shading trial, 2027-01-01).
 */
export const BRIGHT_LIGHTNESS = 20

/** `hex` with `BRIGHT_LIGHTNESS` more points of HSL lightness (at most 100). */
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
  const light = Math.min(1, l + points / 100)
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
 * A tile's or prop's info with a Bright palette colour drawn at today's
 * `BRIGHT_LIGHTNESS`: `colors[0]` is stored already brightened, so a colour
 * saved when Bright added a different amount is re-derived from `paletteColors[0]`. A
 * plain palette colour, a custom colour or a bad hex is left as it is.
 *
 * @param {object} info
 * @returns {object}
 */
export function withPaletteColor(info) {
  const palette = info?.paletteColors?.[0]
  if (!palette?.bright || !normalHex(palette.hex)) return info
  const shown = shownHex(palette, true)
  if (sameHex(shown, info.colors?.[0])) return info
  return { ...info, colors: [shown, ...(info.colors ?? []).slice(1)] }
}

/** A palette colour as drawn: its own, or brightened. */
export function shownHex(color, bright) {
  return bright ? brighten(color.hex) : normalHex(color.hex)
}

/**
 * The palette colour `value` is, checking the bright colours first and then
 * the colours themselves: `{ color, bright }`, or null for a custom colour.
 */
export function paletteMatch(colors, value) {
  for (const bright of [true, false]) {
    const color = colors.find((each) => sameHex(shownHex(each, bright), value))
    if (color) return { color, bright }
  }
  return null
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
 *   bright?: boolean,
 *   error?: string,
 *   onPick: (hex: string, palette: { hex: string, bright: boolean }) => void,
 *   onClose: () => void,
 * }} props - `anchor` is the field, or null while closed;
 *   `value` is the current colour, marked when a swatch is drawn in it;
 *   `bright` is the colour's stored Bright setting, used when it matches no
 *   swatch. `onPick` hears the colour drawn and the palette colour picked.
 */
export function ColorPalette({
  anchor,
  colors,
  value,
  bright = false,
  error,
  onPick,
  onClose,
}) {
  const theme = currentTheme.value
  const tips = useContext(TooltipContext)
  const [text, setText] = useState('')
  const [lit, setLit] = useState(false)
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
    onOpen=${() => {
      setText('')
      // Bright as the current colour is: a bright palette colour first,
      // then a plain one, else the colour's stored setting.
      setLit(paletteMatch(colors, value)?.bright ?? bright)
    }}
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
    <${Checkbox}
      size="tiny"
      label="Bright"
      widthScale="auto"
      checked=${lit}
      data-bright
      onChange=${(e) => setLit(e.target.checked)}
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
                const hex = shownHex(color, lit)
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
                    onPick(hex, { hex: normalHex(color.hex), bright: lit })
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
 *   palette?: { hex: string, bright: boolean }|null,
 *   colors?: { label: string, hex: string }[],
 *   error?: string,
 *   disabled?: boolean,
 *   onChange: (hex: string, palette: { hex: string, bright: boolean }|null) => void,
 * }} props - `palette` is the palette colour the value was picked as;
 *   `onChange` hears it too, or null for a custom colour
 */
export function ColorField({
  value,
  palette = null,
  colors = [],
  error = '',
  disabled = false,
  onChange,
}) {
  const [anchor, setAnchor] = useState(null)
  return html`
    <${Input}
      size="small"
      widthScale="compact"
      type="color"
      value=${value}
      aria-label="colour"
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
      bright=${Boolean(palette?.bright)}
      error=${error}
      onPick=${onChange}
      onClose=${() => setAnchor(null)}
    />
  `
}
