// A small popup panel anchored beside the control that opened it, drawn like
// the number prompt. A click outside it (and outside any popup opened from
// it) or Escape closes it; popups stack through popup-layers.mjs, so a panel,
// a panel opened from it, a context menu and a number prompt can all be open
// at once. The Initiative panel uses it for a combatant's items and spells.
import { html } from 'htm/preact'
import { createPortal } from 'preact/compat'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { clampToViewport, menuOrigin } from './context-menu.mjs'
import { KEEP_PANELS_ATTRIBUTE } from './floating-panel-host.mjs'
import { popupDepth, pushPopupLayer } from './popup-layers.mjs'

/** The bottom popup panel's z-index: under the context menu (15000). */
export const POPUP_PANEL_Z_INDEX = 14000

function panelClass(theme) {
  return css`
    position: fixed;
    min-width: 12em;
    max-width: min(24em, calc(100vw - 8px));
    max-height: 60vh;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.small.gap};
    padding: ${theme.spacing.small.padding};
    background: ${theme.colors.background.elevated};
    border: 1px solid ${theme.colors.border.secondary};
    border-radius: ${theme.border.radius.medium};
    box-shadow: ${theme.shadow.elevated};
    font-size: ${theme.typography.fontSize.small};
    color: ${theme.colors.text.primary};
    outline: none;
    & > .popup-heading {
      font-weight: ${theme.typography.fontWeight.bold};
      color: ${theme.colors.text.secondary};
    }
  `
}

/**
 * @param {{ x: number, y: number, align?: 'left'|'right', heading: string,
 *   exempt?: () => Element|null, onClose: () => void, children?: any }} props -
 *   `x`, `y`: where it opens (viewport coordinates); `exempt`: the control
 *   that opened it, which toggles it rather than counting as outside
 */
export function PopupPanel({
  x,
  y,
  align = 'left',
  heading,
  exempt,
  onClose,
  children,
  ...rest
}) {
  const ref = useRef(null)
  const [position, setPosition] = useState(null)
  const [depth] = useState(() => popupDepth())
  const close = useRef(onClose)
  close.current = onClose

  useLayoutEffect(() => {
    const rect = ref.current?.getBoundingClientRect() ?? { width: 0, height: 0 }
    setPosition(
      clampToViewport(menuOrigin({ x, y, align }, rect), rect, {
        width: window.innerWidth,
        height: window.innerHeight,
      }),
    )
  }, [x, y, align])

  useEffect(
    () =>
      pushPopupLayer({
        element: () => ref.current,
        exempt,
        managed: true,
        onClose: () => close.current?.(),
      }),
    [],
  )

  // Take the focus once placed, so Escape and Tab start here.
  useLayoutEffect(() => {
    if (position) ref.current?.focus()
  }, [Boolean(position)])

  return createPortal(
    html`<div
      ref=${ref}
      class=${panelClass(currentTheme.value)}
      role="dialog"
      aria-label=${heading}
      tabindex="-1"
      data-popup-panel
      style=${{
        zIndex: POPUP_PANEL_Z_INDEX + depth,
        ...(position
          ? { left: `${position.x}px`, top: `${position.y}px` }
          : { left: `${x}px`, top: `${y}px`, visibility: 'hidden' }),
      }}
      ...${{ [KEEP_PANELS_ATTRIBUTE]: '' }}
      ...${rest}
    >
      <div class="popup-heading">${heading}</div>
      ${children}
    </div>`,
    document.body,
  )
}
