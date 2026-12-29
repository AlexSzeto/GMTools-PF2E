// ItemTable: a list of named things the GM manages, as a compact table
// (docs/list-conventions.md). A header row, one row per item with the
// current one marked by a chevron, a click on a row (not its controls) to
// make it current, values as labels edited in place, rows dragged to
// reorder (between lists of the same group too), an empty last row to add
// one by typing, and a small trash icon at the far right.
import { html } from 'htm/preact'
import { useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Icon } from '../../custom-ui/layout/icon.mjs'
import { useTooltipHandlers } from '../../custom-ui/overlays/tooltip.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { InlineEdit } from '../inline-edit.mjs'
import { DROP_AREA_BORDER_WIDTH, dropAreaBorder } from './drop-area.mjs'

/** Where a click is on one of a row's controls rather than the row. */
const CONTROLS = 'input, button, a, label, textarea'

/** The drop spot after the last row. */
const END = Symbol('end')

/** The data type a dragged row of `group` carries: JSON `{ id, list }`. */
export function rowDragType(group) {
  return `application/x-gmtools-${group}-row`
}

// The row being dragged, `{ group, list, id }`: a drag's data can only be
// read on drop, so a row uses this to ignore itself while hovered.
let dragged = null

/**
 * Moves an item between lists (or within one): `lists` maps a list's name
 * to its items; the item with `id` leaves `from` and lands in `to` at
 * `index`, counted with it already gone. Returns new lists.
 *
 * @param {Record<string, { id: string }[]>} lists
 * @param {{ id: string, from: string, to: string, index: number }} move
 */
export function moveBetween(lists, { id, from, to, index }) {
  const item = lists[from]?.find((x) => x.id === id)
  if (!item) return lists
  const next = { ...lists, [from]: lists[from].filter((x) => x.id !== id) }
  const target = next[to].slice()
  target.splice(Math.max(0, Math.min(index, target.length)), 0, item)
  next[to] = target
  return next
}

function tableClass(theme, columns) {
  const quiet = theme.colors.text.secondary
  return css`
    display: grid;
    grid-template-columns: ${columns};
    column-gap: ${theme.spacing.small.gap};
    font-size: ${theme.typography.fontSize.medium};
    & .row {
      display: grid;
      grid-column: 1 / -1;
      grid-template-columns: ${columns};
      grid-template-columns: subgrid;
      align-items: center;
      padding: 2px ${theme.spacing.tiny.gap};
      /* As wide as the drop outline, so showing one moves nothing. */
      border: ${dropAreaBorder(theme, false)};
      border-radius: ${theme.border.radius.small};
    }
    & .row[data-drop='over'] {
      border: ${dropAreaBorder(theme, true)};
    }
    & .row.item[data-activates] {
      cursor: pointer;
    }
    & .row.item[data-activates]:hover {
      background: ${theme.colors.background.hover};
    }
    & .row.item[data-current] {
      background: ${theme.colors.background.tertiary};
      cursor: default;
    }
    & .row.item[data-dragging] {
      opacity: 0.4;
    }
    & .row.item:focus-visible {
      outline: 2px solid ${theme.colors.primary.border};
      outline-offset: -2px;
    }
    & .head > * {
      font-size: ${theme.typography.fontSize.small};
      color: ${quiet};
      font-weight: ${theme.typography.fontWeight.bold};
    }
    /* Header text starts where the labels' text does. */
    & .head > .text {
      padding-left: calc(4px + 2px);
    }
    & .marker {
      display: inline-flex;
      color: ${theme.colors.primary.highlight};
    }
    & .cell {
      min-width: 0;
    }
    & .label {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      padding: 1px 4px;
      font: inherit;
      text-align: left;
      color: inherit;
      background: none;
      border: 2px solid transparent;
      border-radius: ${theme.border.radius.small};
      cursor: text;
    }
    & .label:hover,
    & .label:focus-visible {
      border-color: ${theme.colors.border.secondary};
      outline: none;
    }
    /* A blank value, and the field that adds an item: the homebrew
       editor's blank slot, a faded dashed box holding the field's name. */
    & .label.blank,
    & .field.adding {
      color: ${quiet};
      border: ${DROP_AREA_BORDER_WIDTH} dashed ${theme.colors.border.secondary};
      opacity: 0.55;
    }
    & .label.blank:hover,
    & .label.blank:focus-visible {
      opacity: 1;
      background: ${theme.colors.background.hover};
    }
    & .field {
      width: 100%;
      box-sizing: border-box;
      font: inherit;
      padding: 1px 4px;
      color: ${theme.colors.text.primary};
      background-color: ${theme.colors.background.tertiary};
      border: 2px ${theme.border.style} ${theme.colors.border.primary};
      border-radius: ${theme.border.radius.small};
      outline: none;
    }
    & .field:focus {
      box-shadow: 0 0 0 2px ${theme.colors.primary.border};
    }
    & .field::placeholder {
      color: ${quiet};
    }
    & .field.adding {
      background: none;
    }
    & .field.adding:hover,
    & .field.adding:focus {
      opacity: 1;
      box-shadow: none;
      border-style: dashed;
      color: ${theme.colors.text.primary};
    }
    & .add-row > .add-cell {
      grid-column: 2 / -1;
    }
    & .tool {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 1.5em;
      height: 1.5em;
      padding: 0;
      border: none;
      border-radius: ${theme.border.radius.small};
      background: none;
      color: ${quiet};
      cursor: pointer;
    }
    & .tools {
      display: inline-flex;
      gap: ${theme.spacing.tiny.gap};
    }
    & .tool[aria-pressed='true'] {
      color: ${theme.colors.text.primary};
    }
    & .tool:hover,
    & .tool:focus-visible {
      color: ${theme.colors.text.primary};
      background: ${theme.colors.background.hover};
      outline: none;
    }
  `
}

/** A value shown as a label; a click edits it. */
function ValueLabel({ text, hint, label, tooltip, onEdit, ...rest }) {
  const hover = useTooltipHandlers(tooltip)
  const blank = !text
  return html`<button
    type="button"
    class=${blank ? 'label blank' : 'label'}
    aria-label=${label}
    ...${hover}
    onClick=${onEdit}
    ...${rest}
  >
    ${blank ? hint : text}
  </button>`
}

/** The small icon button at the far right of a row. */
function Tool({ label, icon, onClick, ...rest }) {
  const hover = useTooltipHandlers(label)
  return html`<button
    type="button"
    class="tool"
    aria-label=${label}
    ...${hover}
    onClick=${onClick}
    ...${rest}
  >
    <${Icon} name=${icon} size="16px" />
  </button>`
}

/**
 * The empty last row's field: typing a name and pressing Enter adds the
 * item; Escape empties it. The text stays when adding fails.
 */
function AddField({ hint, onAdd }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const add = async () => {
    const name = text.trim()
    if (!name || busy) return
    setBusy(true)
    try {
      await onAdd(name)
      setText('')
    } catch {
      // The list shows what went wrong; the name stays to try again.
    } finally {
      setBusy(false)
    }
  }
  return html`<input
    class="field adding"
    aria-label=${hint}
    placeholder=${hint}
    autocomplete="off"
    data-add-field
    value=${text}
    disabled=${busy}
    onInput=${(e) => setText(e.target.value)}
    onKeyDown=${(e) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        add()
      } else if (e.key === 'Escape' && text) {
        e.preventDefault()
        e.stopPropagation()
        setText('')
      }
    }}
  />`
}

/**
 * @param {{
 *   label: string,
 *   items: { id: string, name: string }[],
 *   current?: string|null,
 *   fields?: { key: string, heading: string, hint?: string, required?: boolean, width?: string }[],
 *   onActivate?: (item: object) => void,
 *   activateLabel?: (item: object) => string,
 *   onEdit?: (item: object, key: string, value: string) => void,
 *   onAdd?: (name: string) => Promise<unknown>,
 *   addHint?: string,
 *   canDelete?: (item: object) => boolean,
 *   onDelete?: (item: object) => void,
 *   rowActions?: (item: object) => { label: string, icon: string, onClick: () => void, pressed?: boolean, data?: string }[],
 *   group?: string|null,
 *   list?: string,
 *   onMove?: (move: { id: string, from: string, to: string, index: number }) => void,
 * }} props
 *   `fields` are the columns after the chevron, each a label edited in place
 *   (the first is the name; a `required` one keeps its old value when
 *   cleared). `group` turns on dragging: rows drag within the list and to
 *   any other list of the same group, and `onMove` gets where one landed
 *   (`moveBetween` applies it). `onAdd` rejects to keep the typed name.
 *   `rowActions` adds small icon buttons just left of the trash (`pressed`
 *   marks a toggle that is on; `data` names a `data-` attribute for it).
 */
export function ItemTable({
  label,
  items,
  current = null,
  fields = [{ key: 'name', heading: 'Name', required: true }],
  onActivate,
  activateLabel = (item) => item.name,
  onEdit,
  onAdd,
  addHint = 'new',
  canDelete = () => false,
  onDelete,
  rowActions = null,
  group = null,
  list = 'items',
  onMove,
  ...rest
}) {
  const theme = currentTheme.value
  // The value being edited: `{ id, key }`.
  const [editing, setEditing] = useState(null)
  const [dragging, setDragging] = useState(null)
  // Where a dragged row would land: an item id or END.
  const [drop, setDrop] = useState(null)
  const type = group ? rowDragType(group) : null
  const columns = [
    '1.25em',
    ...fields.map((f) => f.width ?? 'minmax(0, 1fr)'),
    rowActions ? 'max-content' : '1.75em',
  ].join(' ')

  const isRowDrag = (event) =>
    Boolean(type) && [...(event.dataTransfer?.types ?? [])].includes(type)

  /** The dragged row, from the drop's data or the one this page started. */
  const readDrag = (event) => {
    try {
      const payload = JSON.parse(event.dataTransfer.getData(type))
      if (typeof payload?.id === 'string') return payload
    } catch {
      // Fall back to the drag this page started.
    }
    return dragged?.group === group ? dragged : null
  }

  /** Lands the dragged row on the row at `at`, or after the last (END). */
  const land = (event, at) => {
    event.preventDefault()
    const payload = readDrag(event)
    setDrop(null)
    setDragging(null)
    dragged = null
    if (!payload) return
    const same = payload.list === list
    const from = same ? items.findIndex((x) => x.id === payload.id) : -1
    let index
    if (at === END) index = same ? items.length - 1 : items.length
    else index = at
    if (same && (from === -1 || from === index)) return
    onMove?.({ id: payload.id, from: payload.list, to: list, index })
  }

  const dropProps = (spot, at) =>
    type
      ? {
          onDragOver: (e) => {
            if (!isRowDrag(e)) return
            e.preventDefault()
            e.dataTransfer.dropEffect = 'move'
            // A row over itself shows nothing: dropping it there changes
            // nothing.
            const over =
              spot !== END && dragged?.id === spot && dragged.list === list
                ? null
                : spot
            if (drop !== over) setDrop(over)
          },
          onDragLeave: (e) => {
            if (!e.currentTarget.contains(e.relatedTarget))
              setDrop((d) => (d === spot ? null : d))
          },
          onDrop: (e) => isRowDrag(e) && land(e, at),
        }
      : {}

  const commit = (item, field, text) => {
    setEditing(null)
    const value = text.trim()
    if (field.required && !value) return
    if (value === (item[field.key] ?? '')) return
    onEdit?.(item, field.key, value)
  }

  const row = (item, index) => {
    const isCurrent = item.id === current
    const activates = Boolean(onActivate) && !isCurrent
    const activate = () => activates && onActivate(item)
    return html`<div
      class="row item"
      role="row"
      key=${item.id}
      tabindex=${activates ? 0 : undefined}
      aria-label=${activates ? activateLabel(item) : undefined}
      aria-current=${isCurrent ? 'true' : undefined}
      data-item=${item.name}
      data-current=${isCurrent || undefined}
      data-activates=${activates || undefined}
      data-dragging=${dragging === item.id || undefined}
      data-drop=${drop === item.id ? 'over' : undefined}
      onPointerDown=${(e) => {
        if (type) e.currentTarget.draggable = !e.target.closest?.(CONTROLS)
      }}
      onDragStart=${(e) => {
        if (!type) return
        e.dataTransfer.setData(type, JSON.stringify({ id: item.id, list }))
        e.dataTransfer.effectAllowed = 'move'
        dragged = { group, list, id: item.id }
        setDragging(item.id)
      }}
      onDragEnd=${() => {
        dragged = null
        setDragging(null)
        setDrop(null)
      }}
      ...${dropProps(item.id, index)}
      onClick=${(e) => {
        if (e.target.closest?.(CONTROLS)) return
        activate()
      }}
      onKeyDown=${(e) => {
        if (e.target !== e.currentTarget) return
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          activate()
        }
      }}
    >
      <span
        class="marker"
        role="cell"
        aria-label=${isCurrent ? 'Current' : undefined}
      >
        ${isCurrent && html`<${Icon} name="chevron-right" size="16px" />`}
      </span>
      ${fields.map(
        (field) =>
          html`<span class="cell" role="cell" key=${field.key}>
            ${
              editing?.id === item.id && editing.key === field.key
                ? html`<${InlineEdit}
                    value=${item[field.key] ?? ''}
                    label=${`${field.heading} of ${item.name}`}
                    placeholder=${field.hint ?? field.heading.toLowerCase()}
                    data-field-input=${field.key}
                    onCommit=${(text) => commit(item, field, text)}
                    onCancel=${() => setEditing(null)}
                  />`
                : html`<${ValueLabel}
                    text=${item[field.key] ?? ''}
                    hint=${field.hint ?? field.heading.toLowerCase()}
                    label=${`${field.heading} of ${item.name}`}
                    tooltip=${onEdit ? `edit ${field.heading.toLowerCase()}` : null}
                    data-field=${field.key}
                    onEdit=${() =>
                      onEdit && setEditing({ id: item.id, key: field.key })}
                  />`
            }
          </span>`,
      )}
      <span role="cell" class="tools">
        ${(rowActions?.(item) ?? []).map(
          (action) =>
            html`<${Tool}
              key=${action.label}
              label=${action.label}
              icon=${action.icon}
              aria-pressed=${action.pressed === undefined ? undefined : String(action.pressed)}
              ...${action.data ? { [`data-${action.data}`]: true } : {}}
              onClick=${action.onClick}
            />`,
        )}
        ${
          onDelete &&
          canDelete(item) &&
          html`<${Tool}
            label=${`delete ${item.name}`}
            icon="trash"
            data-delete
            onClick=${() => onDelete(item)}
          />`
        }
      </span>
    </div>`
  }

  return html`<div
    class=${tableClass(theme, columns)}
    role="table"
    aria-label=${label}
    data-item-table=${list}
    ...${rest}
  >
    <div class="row head" role="row">
      <span role="columnheader" aria-label="Current"></span>
      ${fields.map(
        (field) =>
          html`<span role="columnheader" class="text" key=${field.key}
            >${field.heading}</span
          >`,
      )}
      <span role="columnheader" aria-label="Delete"></span>
    </div>
    ${items.map(row)}
    ${
      onAdd
        ? html`<div
            class="row add-row"
            role="row"
            data-drop=${drop === END ? 'over' : undefined}
            ...${dropProps(END, END)}
          >
            <span role="cell"></span>
            <span class="add-cell" role="cell">
              <${AddField} hint=${addHint} onAdd=${onAdd} />
            </span>
          </div>`
        : type &&
          html`<div
            class="row add-row"
            role="row"
            data-drop=${drop === END ? 'over' : undefined}
            ...${dropProps(END, END)}
          ></div>`
    }
  </div>`
}
