// Pointer-positioned menu of actions, shown on a right-click.
import { html } from 'htm/preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { css, styled } from '../../custom-ui/goober-setup.mjs'
import { Icon } from '../../custom-ui/layout/icon.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { KEEP_PANELS_ATTRIBUTE } from './floating-panel-host.mjs'
import { createStore, useStore } from './store.mjs'
import { pushPopupLayer } from './popup-layers.mjs'

/**
 * `{ x, y, items: [{ id, label, icon, run, dividerBefore?, shortcut? }], keepFocus?, align? }`
 * or null. An item with `dividerBefore` has a horizontal rule above it; one
 * with `shortcut` shows its key combination at its right edge.
 * `align: 'right'` makes `x` the menu's right edge, so it opens to the left.
 */
export const contextMenu = createStore(null)

/**
 * Shows a menu at viewport coordinates. An empty item list shows nothing.
 *
 * With `keepFocus`, focus stays where it was (an editor keeps its selection
 * showing): the menu is worked by pointer and by the keys it listens for,
 * and any other key closes it and goes on to the focused element.
 */
export function showContextMenu({
  x,
  y,
  items,
  keepFocus = false,
  align = 'left',
}) {
  contextMenu.value = items.length ? { x, y, items, keepFocus, align } : null
}

/**
 * The menu's top-left corner before clamping: at `x`, or, right-aligned, its
 * width to the left of `x` so its right edge sits at `x`.
 *
 * @param {{ x: number, y: number, align?: string }} menu
 * @param {{ width: number }} size - The menu's measured size
 */
export function menuOrigin(menu, size) {
  return {
    x: menu.align === 'right' ? menu.x - size.width : menu.x,
    y: menu.y,
  }
}

/** Keys that only modify another key, so pressing one keeps the menu open. */
const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta'])

export function hideContextMenu() {
  contextMenu.value = null
}

/** Class for the menu list; a plain element so its ref is the DOM node. */
function menuClass(theme) {
  return css`
    position: fixed;
    /* Above modals (10000), below select popovers (20000). */
    z-index: 15000;
    min-width: 180px;
    list-style: none;
    padding: ${theme.spacing.small.padding};
    background: ${theme.colors.background.elevated};
    border: 1px solid ${theme.colors.border.secondary};
    border-radius: ${theme.border.radius.medium};
    box-shadow: ${theme.shadow.elevated};
  `
}

const Divider = styled('li')`
  height: 0;
  margin: ${() => currentTheme.value.spacing.small.gap} 0;
  border-top: 1px solid ${() => currentTheme.value.colors.border.secondary};
`

const Item = styled('button')`
  display: flex;
  align-items: center;
  gap: ${() => currentTheme.value.spacing.medium.gap};
  width: 100%;
  border: none;
  background: transparent;
  cursor: pointer;
  text-align: left;
  /* One line per item: the menu widens for a label and its shortcut. */
  white-space: nowrap;
  font-family: inherit;
  font-size: ${() => currentTheme.value.typography.fontSize.medium};
  color: ${() => currentTheme.value.colors.text.primary};
  padding: ${() => currentTheme.value.spacing.small.padding}
    ${() => currentTheme.value.spacing.medium.padding};
  border-radius: ${() => currentTheme.value.border.radius.small};
  &:hover,
  &:focus,
  &[data-active] {
    background: ${() => currentTheme.value.colors.background.hover};
    outline: none;
  }
`

// The key combination at an item's right edge, kept as written ("Ctrl+Shift+F").
const Shortcut = styled('span')`
  margin-left: auto;
  padding-left: ${() => currentTheme.value.spacing.large.gap};
  font-size: ${() => currentTheme.value.typography.fontSize.small};
  color: ${() => currentTheme.value.colors.text.secondary};
  white-space: nowrap;
`
Shortcut.className = 'context-menu-shortcut'

/**
 * The item index after a navigation key, wrapping at both ends. Returns null
 * for keys that do not move.
 *
 * @param {string} key
 * @param {number} index - Current index, or -1 for none
 * @param {number} count
 */
export function nextMenuIndex(key, index, count) {
  if (!count) return null
  if (key === 'ArrowDown') return index < 0 ? 0 : (index + 1) % count
  if (key === 'ArrowUp')
    return index < 0 ? count - 1 : (index - 1 + count) % count
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  return null
}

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

/** Closes the menu and runs one of its items. */
function choose(item) {
  hideContextMenu()
  item.run()
}

/**
 * Renders the open context menu. Mount once, in the workspace shell. The
 * menu takes the keyboard while it is open: Up and Down (and Home and End)
 * move between items, Enter runs the highlighted one and Escape closes it,
 * wherever focus is.
 */
export function ContextMenuHost() {
  const menu = useStore(contextMenu)
  const ref = useRef(null)
  const [position, setPosition] = useState(null)
  const [active, setActive] = useState(0)
  const activeRef = useRef(0)
  activeRef.current = active

  useLayoutEffect(() => {
    setActive(0)
    if (!menu) return setPosition(null)
    const rect = ref.current?.getBoundingClientRect() ?? { width: 0, height: 0 }
    setPosition(
      clampToViewport(menuOrigin(menu, rect), rect, {
        width: window.innerWidth,
        height: window.innerHeight,
      }),
    )
    if (!menu.keepFocus) ref.current?.querySelector('button')?.focus()
  }, [menu])

  useEffect(() => {
    if (!menu || menu.keepFocus) return
    ref.current?.querySelectorAll('[role="menuitem"]')[active]?.focus()
  }, [menu, active])

  // A popup panel under this one must not take a click in it for a click
  // outside (see popup-layers.mjs). This closes itself, so it is unmanaged.
  useEffect(() => {
    if (!menu) return
    return pushPopupLayer({ element: () => ref.current, managed: false })
  }, [menu])

  useEffect(() => {
    if (!menu) return
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        hideContextMenu()
        return
      }
      if (event.key === 'Enter') {
        const item = menu.items[activeRef.current]
        if (!item) return
        event.preventDefault()
        event.stopPropagation()
        choose(item)
        return
      }
      const next = nextMenuIndex(
        event.key,
        activeRef.current,
        menu.items.length,
      )
      if (next === null) {
        if (menu.keepFocus && !MODIFIER_KEYS.has(event.key)) hideContextMenu()
        return
      }
      event.preventDefault()
      event.stopPropagation()
      setActive(next)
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
      onMouseDown=${menu.keepFocus ? (event) => event.preventDefault() : undefined}
      ...${{ [KEEP_PANELS_ATTRIBUTE]: '' }}
    >
      ${menu.items.map(
        (item, index) => html`
          ${
            item.dividerBefore &&
            index > 0 &&
            html`<${Divider} key=${`${item.id}:divider`} role="separator" />`
          }
          <li key=${item.id}>
            <${Item}
              role="menuitem"
              tabIndex=${index === active ? 0 : -1}
              data-active=${index === active ? '' : undefined}
              onMouseEnter=${() => setActive(index)}
              onClick=${() => choose(item)}
            >
              ${item.icon && html`<${Icon} name=${item.icon} size="18px" />`}
              ${item.label}
              ${
                item.shortcut &&
                html`<${Shortcut} data-shortcut>${item.shortcut}<//>`
              }
            <//>
          </li>
        `,
      )}
    </ul>
  `
}
