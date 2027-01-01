/**
 * A small pop-up under the control that opened it, like a `Select`'s list:
 * not a floating panel and not a second modal. Escape is caught before an
 * open modal's own Escape listener hears it, so it closes only the pop-up;
 * a mousedown outside the pop-up and its anchor closes it too.
 *
 * The colour palette and the map's Visibility panel use it.
 */
import { html } from 'htm/preact'
import { useEffect, useRef } from 'preact/hooks'
import { createPortal } from 'preact/compat'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'

function popupClass(theme) {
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

/**
 * Under the anchor, or over it when there is less room below than
 * `height`; kept `width` from the window's right edge.
 *
 * @param {{ top: number, bottom: number, left: number, right?: number }} rect
 * @param {{ width: number, height: number, align?: 'left'|'right' }} size
 */
export function popupPlacement(rect, { width, height, align = 'left' }) {
  const innerWidth = globalThis.innerWidth ?? 1000
  const innerHeight = globalThis.innerHeight ?? 800
  const start =
    align === 'right' ? (rect.right ?? rect.left) - width : rect.left
  const left = Math.max(4, Math.min(start, innerWidth - width - 40))
  const below = innerHeight - rect.bottom
  return below < height && rect.top > below
    ? { left: `${left}px`, bottom: `${innerHeight - rect.top + 4}px` }
    : { left: `${left}px`, top: `${rect.bottom + 4}px` }
}

/**
 * @param {{
 *   anchor: Element|null,
 *   onClose: () => void,
 *   width: number,
 *   height: number,
 *   align?: 'left'|'right',
 *   onOpen?: () => void,
 *   children?: any,
 * }} props - `anchor` is the control the pop-up hangs from, or null while
 *   closed; `width` and `height` are its expected size, for placing it;
 *   `onOpen` runs each time it opens. Other props go on the pop-up's element.
 */
export function AnchoredPopup({
  anchor,
  onClose,
  width,
  height,
  align = 'left',
  onOpen = () => {},
  children,
  ...rest
}) {
  const theme = currentTheme.value
  const panel = useRef(null)
  const close = useRef(onClose)
  close.current = onClose
  const opened = useRef(onOpen)
  opened.current = onOpen
  const open = Boolean(anchor)

  useEffect(() => {
    if (!open) return undefined
    opened.current()
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      e.preventDefault()
      close.current()
    }
    const onDown = (e) => {
      if (panel.current?.contains(e.target) || anchor?.contains?.(e.target)) {
        return
      }
      close.current()
    }
    window.addEventListener('keydown', onKey, true)
    document.addEventListener('mousedown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      document.removeEventListener('mousedown', onDown)
    }
  }, [open, anchor])

  if (!open) return null
  return createPortal(
    html`<div
      ref=${panel}
      class=${popupClass(theme)}
      style=${popupPlacement(anchor.getBoundingClientRect(), {
        width,
        height,
        align,
      })}
      ...${rest}
    >
      ${children}
    </div>`,
    document.body,
  )
}
