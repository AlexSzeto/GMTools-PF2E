/**
 * The colour field of Import / Manage Tiles and Props: a click opens the
 * filament palette, a searchable grid of the palette's colours anchored
 * under the field, and its context menu's **Custom Color...** opens the
 * browser's own colour picker for a colour outside the palette.
 *
 * The palette is a pop-up like a `Select`'s list, not a second modal: it
 * sits over the import window, and Escape or a click outside closes only
 * the palette.
 */
import { html } from 'htm/preact'
import { useContext, useEffect, useRef, useState } from 'preact/hooks'
import { createPortal } from 'preact/compat'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import {
  TooltipContext,
  tooltipHandlers,
} from '../../custom-ui/overlays/tooltip.mjs'
import { log } from '../../custom-ui/logger.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { SearchInput } from '../search-input.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'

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

/** The tooltip of a swatch: "<label> · <hex>". */
export function colorTip(color) {
  return `${color.label} · ${color.hex}`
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

function panelClass(theme) {
  return css`
    position: fixed;
    z-index: 20000;
    box-sizing: border-box;
    padding: ${theme.spacing.small.padding};
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.small.gap};
    background: ${theme.colors.background.secondary};
    border: ${theme.border.width} ${theme.border.style}
      ${theme.colors.secondary.border};
    border-radius: ${theme.border.radius.medium};
    color: ${theme.colors.text.primary};
    font-family: ${theme.typography.fontFamily};
    font-size: ${theme.typography.fontSize.small};
  `
}

function gridClass(theme) {
  const rows = ROWS_SHOWN * SWATCH_PX + (ROWS_SHOWN - 1) * SWATCH_GAP_PX
  return css`
    display: grid;
    grid-template-columns: repeat(${PALETTE_COLUMNS}, ${SWATCH_PX}px);
    grid-auto-rows: ${SWATCH_PX}px;
    gap: ${SWATCH_GAP_PX}px;
    max-height: min(50vh, ${rows}px);
    overflow-y: auto;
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

/** Under the field, or over it when there is no room below. */
function placement(anchor) {
  const width =
    PALETTE_COLUMNS * SWATCH_PX + (PALETTE_COLUMNS - 1) * SWATCH_GAP_PX
  const left = Math.max(
    4,
    Math.min(anchor.left, (globalThis.innerWidth ?? 1000) - width - 40),
  )
  const below = (globalThis.innerHeight ?? 800) - anchor.bottom
  return below < 260 && anchor.top > below
    ? {
        left: `${left}px`,
        bottom: `${(globalThis.innerHeight ?? 800) - anchor.top + 4}px`,
      }
    : { left: `${left}px`, top: `${anchor.bottom + 4}px` }
}

/**
 * The palette pop-up.
 *
 * @param {{
 *   anchor: { top: number, bottom: number, left: number }|null,
 *   colors: { label: string, hex: string }[],
 *   value?: string,
 *   error?: string,
 *   onPick: (hex: string) => void,
 *   onClose: () => void,
 * }} props - `anchor` is the field's rectangle, or null while closed;
 *   `value` is the current colour, marked when a swatch has its RGB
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
  const panel = useRef(null)
  const close = useRef(onClose)
  close.current = onClose
  const open = Boolean(anchor)

  useEffect(() => {
    if (!open) return undefined
    setText('')
    // Escape closes the palette only: caught before the import window's
    // own Escape listener hears it.
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      e.preventDefault()
      close.current()
    }
    const onDown = (e) => {
      if (!panel.current?.contains(e.target)) close.current()
    }
    window.addEventListener('keydown', onKey, true)
    document.addEventListener('mousedown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      document.removeEventListener('mousedown', onDown)
      tips?.hide?.()
    }
  }, [open])

  if (!open) return null
  const shown = filterPalette(colors, text)
  return createPortal(
    html`<div
      ref=${panel}
      class=${panelClass(theme)}
      style=${placement(anchor)}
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
                ${shown.map(
                  (color) =>
                    html`<button
                      type="button"
                      key=${`${color.label}${color.hex}`}
                      role="option"
                      aria-label=${colorTip(color)}
                      aria-selected=${sameHex(color.hex, value) ? 'true' : 'false'}
                      data-swatch=${color.hex}
                      style=${{ background: color.hex }}
                      ...${tooltipHandlers(tips, colorTip(color))}
                      onClick=${() => {
                        tips?.hide?.()
                        onPick(normalHex(color.hex))
                        close.current()
                      }}
                    ></button>`,
                )}
              </div>`
            : html`<span data-palette-empty>no colors match</span>`
      }
    </div>`,
    document.body,
  )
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
 *   onChange: (hex: string) => void,
 * }} props
 */
export function ColorField({
  value,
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
        const rect = e.currentTarget.getBoundingClientRect()
        setAnchor({ top: rect.top, bottom: rect.bottom, left: rect.left })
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
      onChange=${(e) => onChange(e.target.value)}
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
