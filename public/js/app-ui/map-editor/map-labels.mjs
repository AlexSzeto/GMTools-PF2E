/**
 * Text labels drawn over the map canvas, each centred on its ground point
 * (`{ x, y, text, font }`, see map-model.mjs). They are DOM elements placed
 * with the view's `pointToScreen`, so they use the theme's fonts, can be
 * edited in place and are always above the 3D layers, top down or tilted.
 * In the Labels layer (top down) a click on a label edits it, a drag moves
 * it from grid point to grid point, and a right-click lists its actions;
 * elsewhere they ignore the pointer. Prop names (`propName`, from Prop
 * Names in Visibility) are drawn the same way and never take the pointer.
 */
import { html } from 'htm/preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { deleteLabel, snapToGridPoint, updateLabel } from './map-model.mjs'
import { LABEL_HEIGHT, START_SCALE } from './map-view.mjs'

/** A label's font size in CSS pixels at the first zoom (`START_SCALE`). */
export const LABEL_FONT_PX = Object.freeze({ header: 16, content: 14 })

/** How far the pointer moves before a press on a label is a drag. */
const DRAG_PX = 4

/** `color` (#rgb, #rrggbb, rgb() or rgba()) at `alpha` opacity. */
export function withAlpha(color, alpha) {
  const text = String(color).trim()
  const hex = text.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)
  if (hex) {
    const digits =
      hex[1].length === 3 ? [...hex[1]].map((d) => d + d) : hex[1].match(/../g)
    const [r, g, b] = digits.map((d) => parseInt(d, 16))
    return `rgba(${r}, ${g}, ${b}, ${alpha})`
  }
  const rgb = text.match(/^rgba?\(\s*([^,]+),\s*([^,]+),\s*([^,)]+)/i)
  if (rgb) return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${alpha})`
  return text
}

/**
 * How a label looks in a theme: its font family, its font size at
 * `pxPerSquare` pixels per square, its text colour and its background (the
 * theme's page background at 50%, so the text reads over tiles and grid).
 * The editor and exported pictures both draw labels from this.
 */
export function labelStyle(theme, font, pxPerSquare) {
  const family =
    font === 'header'
      ? (theme.typography.headingFontFamily ?? theme.typography.fontFamily)
      : theme.typography.fontFamily
  return {
    family,
    size:
      (LABEL_FONT_PX[font] ?? LABEL_FONT_PX.content) *
      (pxPerSquare / START_SCALE),
    color: theme.colors.text.primary,
    background: withAlpha(theme.colors.background.primary, 0.5),
  }
}

/**
 * A label's right-click menu: switch its font, or delete it. `onChange`
 * hears the changed map.
 */
export function labelMenuItems(map, index, onChange) {
  const label = map.labels?.[index]
  if (!label) return []
  const header = label.font === 'header'
  return [
    {
      id: 'label-font',
      label: header ? 'Use Content Font' : 'Use Header Font',
      icon: 'edit',
      run: () =>
        onChange(
          updateLabel(map, index, { font: header ? 'content' : 'header' }),
        ),
    },
    {
      id: 'label-delete',
      label: 'Delete',
      icon: 'trash',
      run: () => onChange(deleteLabel(map, index)),
    },
  ]
}

function layerClass() {
  return css`
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
  `
}

function labelClass(theme) {
  return css`
    position: absolute;
    transform: translate(-50%, -50%);
    white-space: nowrap;
    line-height: 1.2;
    padding: 0.1em 0.4em;
    border-radius: ${theme.border.radius.small};
    user-select: none;
    &[data-interactive] {
      pointer-events: auto;
      cursor: grab;
    }
    &[data-moving] {
      cursor: grabbing;
    }
    & input {
      font: inherit;
      color: inherit;
      background: none;
      border: none;
      outline: none;
      padding: 0;
      margin: 0;
      text-align: center;
    }
    &[data-editing] {
      pointer-events: auto;
      outline: 2px solid ${theme.colors.primary.background};
    }
  `
}

/** The ground point under a pointer event, from the map canvas beside us. */
function pointUnder(event, view) {
  const area = event.currentTarget.closest('[data-map-area]')
  const canvas = area?.querySelector('canvas') ?? area
  const rect = canvas?.getBoundingClientRect()
  if (!rect) return null
  return view.screenToPoint(event.clientX - rect.left, event.clientY - rect.top)
}

/**
 * @param {{
 *   view: object|null,
 *   map: object,
 *   interactive: boolean,
 *   editing: { index: number|null, x: number, y: number, text: string, font: string }|null,
 *   onEdit: (index: number) => void,
 *   onEditText: (text: string) => void,
 *   onEditDone: (keep: boolean) => void,
 *   onChange: (map: object) => void,
 * }} props - `editing` is the label being typed (`index` null for a new
 *   one); `onChange` hears a move, a font change or a delete.
 */
export function MapLabels({
  view,
  map,
  interactive,
  editing,
  onEdit,
  onEditText,
  onEditDone,
  onChange,
}) {
  const theme = currentTheme.value
  const [, setTick] = useState(0)
  // A press on a label: `{ index, startX, startY, grab, point, moved }`.
  const press = useRef(null)
  const [moving, setMoving] = useState(null)

  // Follow the camera: pans, zooms, turns and tilting move the labels.
  useEffect(() => {
    if (!view?.onCameraChange) return undefined
    return view.onCameraChange(() => setTick((n) => n + 1))
  }, [view])

  if (!view?.pointToScreen) return null
  const labels = map.labels ?? []

  function onPointerDown(event, index) {
    if (event.button !== 0) return
    event.stopPropagation()
    event.preventDefault()
    event.currentTarget.setPointerCapture?.(event.pointerId)
    const label = labels[index]
    const at = pointUnder(event, view)
    press.current = {
      index,
      startX: event.clientX,
      startY: event.clientY,
      // Where on the label it was grabbed, so it does not jump to the pointer.
      grab: at ? { x: label.x - at.x, y: label.y - at.y } : { x: 0, y: 0 },
      point: { x: label.x, y: label.y },
      moved: false,
    }
  }

  function onPointerMove(event) {
    const current = press.current
    if (!current) return
    if (
      !current.moved &&
      Math.hypot(
        event.clientX - current.startX,
        event.clientY - current.startY,
      ) < DRAG_PX
    ) {
      return
    }
    current.moved = true
    const at = pointUnder(event, view)
    if (!at) return
    current.point = snapToGridPoint({
      x: at.x + current.grab.x,
      y: at.y + current.grab.y,
    })
    setMoving({ index: current.index, ...current.point })
  }

  function onPointerUp() {
    const current = press.current
    press.current = null
    setMoving(null)
    if (!current) return
    if (!current.moved) {
      onEdit(current.index)
      return
    }
    const label = labels[current.index]
    if (label.x === current.point.x && label.y === current.point.y) return
    onChange(updateLabel(map, current.index, current.point))
  }

  function onContextMenu(event, index) {
    event.preventDefault()
    event.stopPropagation()
    showContextMenu({
      x: event.clientX,
      y: event.clientY,
      items: labelMenuItems(map, index, onChange),
    })
  }

  function place(label, font) {
    const at = view.pointToScreen(label.x, label.y, LABEL_HEIGHT)
    if (!at) return null
    const look = labelStyle(theme, font, at.scale)
    return {
      left: `${at.left}px`,
      top: `${at.top}px`,
      fontFamily: look.family,
      fontSize: `${look.size}px`,
      color: look.color,
      background: look.background,
    }
  }

  function editor(label) {
    const style = place(label, label.font)
    if (!style) return null
    return html`<div
      class=${labelClass(theme)}
      style=${style}
      data-editing
      data-label-editor
    >
      <input
        value=${label.text}
        size=${Math.max(4, label.text.length + 1)}
        aria-label="label text"
        ref=${(el) => el && document.activeElement !== el && el.focus()}
        onInput=${(e) => onEditText(e.target.value)}
        onKeyDown=${(e) => {
          e.stopPropagation()
          if (e.key === 'Enter') onEditDone(true)
          else if (e.key === 'Escape') onEditDone(false)
        }}
        onBlur=${() => onEditDone(true)}
      />
    </div>`
  }

  return html`<div class=${layerClass()} data-map-labels>
    ${labels.map((label, index) => {
      if (editing && editing.index === index) {
        return editor({ ...label, text: editing.text })
      }
      const shown = moving?.index === index ? { ...label, ...moving } : label
      const style = place(shown, label.font)
      if (!style) return null
      // A prop's name (Prop Names) is no map label: it never takes the pointer.
      const live = interactive && !label.propName
      return html`<div
        key=${index}
        class=${labelClass(theme)}
        style=${style}
        data-label=${label.propName ? undefined : index}
        data-prop-name=${label.propName ? '' : undefined}
        data-font=${label.font}
        data-interactive=${live ? '' : undefined}
        data-moving=${moving?.index === index ? '' : undefined}
        onPointerDown=${live ? (e) => onPointerDown(e, index) : undefined}
        onPointerMove=${live ? onPointerMove : undefined}
        onPointerUp=${live ? onPointerUp : undefined}
        onContextMenu=${live ? (e) => onContextMenu(e, index) : undefined}
      >
        ${label.text}
      </div>`
    })}
    ${editing && editing.index === null && editor(editing)}
  </div>`
}
