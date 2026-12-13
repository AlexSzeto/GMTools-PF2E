// Pointer-positioned menu of actions, shown on a right-click.
import { html } from 'htm/preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { css, styled } from '../../custom-ui/goober-setup.mjs'
import { Icon } from '../../custom-ui/layout/icon.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { KEEP_PANELS_ATTRIBUTE } from './floating-panel-host.mjs'
import { createStore, useStore } from './store.mjs'

/** `{ x, y, items: [{ id, label, icon, run }] }` or null. */
export const contextMenu = createStore(null)

/** Shows a menu at viewport coordinates. An empty item list shows nothing. */
export function showContextMenu({ x, y, items }) {
  contextMenu.value = items.length ? { x, y, items } : null
}

export function hideContextMenu() {
  contextMenu.value = null
}

/** Class for the menu list; a plain element so its ref is the DOM node. */
function menuClass(theme) {
  return css`
    position: fixed;
    z-index: 2000;
    min-width: 180px;
    list-style: none;
    padding: ${theme.spacing.small.padding};
    background: ${theme.colors.background.elevated};
    border: 1px solid ${theme.colors.border.secondary};
    border-radius: ${theme.border.radius.medium};
    box-shadow: ${theme.shadow.elevated};
  `
}

const Item = styled('button')`
  display: flex;
  align-items: center;
  gap: ${() => currentTheme.value.spacing.medium.gap};
  width: 100%;
  border: none;
  background: transparent;
  cursor: pointer;
  text-align: left;
  font-family: inherit;
  font-size: ${() => currentTheme.value.typography.fontSize.medium};
  color: ${() => currentTheme.value.colors.text.primary};
  padding: ${() => currentTheme.value.spacing.small.padding}
    ${() => currentTheme.value.spacing.medium.padding};
  border-radius: ${() => currentTheme.value.border.radius.small};
  &:hover,
  &:focus {
    background: ${() => currentTheme.value.colors.background.hover};
    outline: none;
  }
`

/** Keeps a box of `size` at `point` inside the viewport. */
export function clampToViewport(point, size, viewport, margin = 4) {
  return {
    x: Math.max(
      margin,
      Math.min(point.x, viewport.width - size.width - margin),
    ),
    y: Math.max(
      margin,
      Math.min(point.y, viewport.height - size.height - margin),
    ),
  }
}

/** Renders the open context menu. Mount once, in the workspace shell. */
export function ContextMenuHost() {
  const menu = useStore(contextMenu)
  const ref = useRef(null)
  const [position, setPosition] = useState(null)

  useLayoutEffect(() => {
    if (!menu) return setPosition(null)
    const rect = ref.current?.getBoundingClientRect() ?? { width: 0, height: 0 }
    setPosition(
      clampToViewport(menu, rect, {
        width: window.innerWidth,
        height: window.innerHeight,
      }),
    )
    ref.current?.querySelector('button')?.focus()
  }, [menu])

  useEffect(() => {
    if (!menu) return
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      hideContextMenu()
    }
    const onMouseDown = (event) => {
      if (!ref.current?.contains(event.target)) hideContextMenu()
    }
    document.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('mousedown', onMouseDown, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('mousedown', onMouseDown, true)
    }
  }, [menu])

  if (!menu) return null
  const at = position ?? menu
  return html`
    <ul
      class=${menuClass(currentTheme.value)}
      ref=${ref}
      role="menu"
      style=${{ left: `${at.x}px`, top: `${at.y}px` }}
      ...${{ [KEEP_PANELS_ATTRIBUTE]: '' }}
    >
      ${menu.items.map(
        (item) => html`
          <li key=${item.id}>
            <${Item}
              role="menuitem"
              onClick=${() => {
                hideContextMenu()
                item.run()
              }}
            >
              ${item.icon && html`<${Icon} name=${item.icon} size="18px" />`}
              ${item.label}
            <//>
          </li>
        `,
      )}
    </ul>
  `
}
