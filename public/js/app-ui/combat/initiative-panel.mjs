// The Initiative panel: the GM's view of an encounter, as a compact table
// with two lines per combatant (the second for conditions, the Items and
// Spells popups, and notes).
// It follows the server's combat stream, so a second window stays in step,
// and saves every change as the whole state.
//
// Every value shows as a label; a click on it edits it (Init, an NPC's name
// and notes in place, HP in a small number pop-up, a condition in its own
// menu). Enter or a click outside keeps the change, Escape drops it. Before
// the encounter the table has an Init column; Start encounter sorts by it and
// hides the column. Rows reorder by dragging; the rest is in the encounter
// menu and each row's menu.
import { html } from 'htm/preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Icon } from '../../custom-ui/layout/icon.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { cardHp } from '../../shared/card-format.mjs'
import {
  adjustHp,
  changeUseCount,
  endCombat,
  addCopies,
  entryFromCard,
  conditionHref,
  conditionKey,
  lowerCondition,
  moveEntryTo,
  nextTurn,
  raiseCondition,
  removeCondition,
  removeEntry,
  setCondition,
  setConditionValue,
  setUseCount,
  startCombat,
  isPartyEntry,
  syncParty,
  turnTo,
  shareInitiative,
  uniqueEntryName,
  updateEntry,
} from '../../shared/combat-format.mjs'
import { cardTarget, cardTitle } from '../cards/card-api.mjs'
import { fetchParty, partyStore } from '../party/party-api.mjs'
import { rulesTarget } from '../rules/rules-api.mjs'
import { rulesHref } from '../../shared/rules-format.mjs'
import {
  ConditionPicker,
  ConditionsLine,
  conditionLabel,
  conditionEntries,
  currentConditionName,
} from './conditions.mjs'
import { UsesButtons, UsesPanel } from './uses-panel.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import {
  droppedCardTarget,
  isAnyCardDrag,
  isRulebookDrag,
} from '../workspace/card-grid.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import {
  DROP_AREA_BORDER_WIDTH,
  dropAreaBorder,
} from '../workspace/drop-area.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { showNumberPrompt } from '../workspace/number-prompt.mjs'
import { PanelActions, PanelMenuButton } from '../workspace/panel-actions.mjs'
import { useStore } from '../workspace/store.mjs'
import {
  addRequest,
  combatProblem,
  fetchCombat,
  saveCombat,
  watchCombat,
} from './combat-api.mjs'
import { useTooltipHandlers } from '../../custom-ui/overlays/tooltip.mjs'

/** The drag data type for a row being moved. */
export const ROW_DRAG_TYPE = 'application/x-dm-tools-combat-row'

/** The drop target id of the empty row after the last. */
const END = Symbol('end')

/** What a press starts or uses, rather than a drag or a turn jump. */
const ROW_CONTROLS = 'input, button, a, label'

/**
 * The table's columns: before the encounter Init, name, HP, menu, remove;
 * during it the turn marker takes Init's place.
 */
const COLUMNS_BEFORE = '3.5em minmax(0, 1fr) 3.5em 1.75em 1.75em'
const COLUMNS_DURING = '1.25em minmax(0, 1fr) 3.5em 1.75em 1.75em'

/** The text a number field shows. */
function numberText(value) {
  return value === null || value === undefined ? '' : String(value)
}

/**
 * A typed number: `null` for a blank, `undefined` when it is not a number.
 * @param {string} text
 * @param {boolean} whole - Whole numbers only
 */
export function parseNumber(text, whole) {
  const trimmed = String(text ?? '').trim()
  if (trimmed === '') return null
  const value = Number(trimmed)
  if (!Number.isFinite(value)) return undefined
  if (whole && !Number.isInteger(value)) return undefined
  return value
}

function panelClass(theme) {
  const quiet = theme.colors.text.secondary
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.small.gap};
    width: 100%;
    font-size: ${theme.typography.fontSize.medium};
    /* One grid for the whole table: the header and every row use its
       columns (subgrid), so they cannot size their columns apart. The
       widths are in em, which resolves against the table's own font size,
       not the smaller header text. */
    & .table {
      display: grid;
      grid-template-columns: var(--columns);
      column-gap: ${theme.spacing.small.gap};
    }
    & .row {
      display: grid;
      grid-column: 1 / -1;
      /* Browsers without subgrid still get the same tracks. */
      grid-template-columns: var(--columns);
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
    /* The empty row after the last: a row dropped here moves to the end, and
       a click adds a creature. The homebrew editor's blank-slot look. */
    & .row-end {
      display: block;
      width: 100%;
      box-sizing: border-box;
      grid-column: 1 / -1;
      margin-top: ${theme.spacing.tiny.gap};
      padding: ${theme.spacing.small.padding};
      font: inherit;
      text-align: left;
      color: ${quiet};
      background: none;
      border: ${DROP_AREA_BORDER_WIDTH} dashed ${theme.colors.border.secondary};
      border-radius: ${theme.border.radius.small};
      opacity: 0.55;
      cursor: pointer;
    }
    & .row-end:hover,
    & .row-end:focus-visible {
      opacity: 1;
      background: ${theme.colors.background.hover};
      outline: none;
    }
    & .row-end[data-drop='over'] {
      opacity: 1;
      border: ${dropAreaBorder(theme, true)};
    }
    /* In the table the empty row starts where the names' text does: in the
       name column of a row-shaped wrapper (the rows' border and padding,
       past the Init or turn column), then past the labels' padding and
       border. */
    & .row.end-slot {
      border-color: transparent;
    }
    & .row.end-slot > .row-end {
      grid-column: 2 / -1;
      width: auto;
      margin-left: calc(4px + 2px);
    }
    /* The header's smaller text is set on its cells, not the row, so
       nothing about the row's sizing differs from the entries'. */
    & .head > * {
      font-size: ${theme.typography.fontSize.small};
      color: ${quiet};
      font-weight: ${theme.typography.fontWeight.bold};
    }
    /* Every column is left aligned. Header text starts where the labels'
       text does: past their padding and border. */
    & .head > .number,
    & .head > .name,
    & .head > .hp {
      padding-left: calc(4px + 2px);
    }
    & .entry[data-active-encounter] {
      cursor: pointer;
    }
    & .entry[data-current] {
      background: ${theme.colors.background.tertiary};
    }
    & .entry[data-dragging] {
      opacity: 0.4;
    }
    & .marker {
      display: inline-flex;
      color: ${theme.colors.primary.highlight};
    }
    & .name {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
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
    & .label.number {
      width: 100%;
      text-align: left;
    }
    & .label.static {
      cursor: inherit;
      border-color: transparent;
    }
    /* A name that shows its card on a click: the dotted-underline button of
       conditions and Items/Spells, in the label's box so it lines up. */
    & .label.show {
      cursor: pointer;
      text-decoration: underline;
      text-decoration-style: dotted;
      text-decoration-color: ${theme.colors.text.secondary};
      text-underline-offset: 2px;
    }
    & .label.show:hover,
    & .label.show:focus-visible {
      border-color: transparent;
      text-decoration-style: solid;
      text-decoration-color: currentColor;
    }
    & .label.blank {
      color: ${quiet};
    }
    /* Before the encounter a value not filled in yet is the homebrew
       editor's blank slot: a faded dashed box holding the field's name. */
    &[data-pre-encounter] .label.blank {
      border: 2px dashed ${theme.colors.border.secondary};
      opacity: 0.55;
    }
    &[data-pre-encounter] .label.blank:hover,
    &[data-pre-encounter] .label.blank:focus-visible {
      opacity: 1;
      background: ${theme.colors.background.hover};
    }
    & .name .field {
      font-weight: inherit;
    }
    & .kind {
      margin-left: ${theme.spacing.small.gap};
      font-size: ${theme.typography.fontSize.small};
      color: ${quiet};
    }
    & .number,
    & .hp {
      font-variant-numeric: tabular-nums;
      text-align: left;
    }
    & .field {
      width: 100%;
      box-sizing: border-box;
      font: inherit;
      font-variant-numeric: tabular-nums;
      padding: 1px 4px;
      color: ${theme.colors.text.primary};
      /* The themed inputs' border and background, with less padding. */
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
    & .hp button {
      cursor: pointer;
    }
    & .entry[data-down] .hp button {
      color: ${theme.colors.danger.background};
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
    & .tool:hover,
    & .tool:focus-visible {
      color: ${theme.colors.text.primary};
      background: ${theme.colors.background.hover};
      outline: none;
    }
    & .second {
      grid-column: 1 / -1;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 2px ${theme.spacing.medium.gap};
      font-size: ${theme.typography.fontSize.small};
      color: ${quiet};
    }
    /* During the encounter the second line starts after the turn marker. */
    & .entry[data-active-encounter] .second {
      grid-column: 2 / -1;
    }
    /* The notes label and its field take the same room, so a click to
       edit moves nothing. */
    & .second .notes,
    & .second .notes-field {
      flex: 1 1 10em;
      min-width: 8em;
    }
    & .second .notes {
      white-space: normal;
      color: ${theme.colors.text.primary};
    }
    & .second .notes.blank {
      color: ${quiet};
    }
    & .add-form {
      display: flex;
      flex-wrap: wrap;
      gap: ${theme.spacing.small.gap};
    }
  `
}

/** A small icon-only button for a row. */
function Tool({ label, icon, onClick, ...rest }) {
  const hover = useTooltipHandlers(label)
  return html`<button
    type="button"
    class="tool"
    ...${hover}
    aria-label=${label}
    onClick=${onClick}
    ...${rest}
  >
    <${Icon} name=${icon} size="16px" />
  </button>`
}

/**
 * A value being edited in place: focused and selected as it opens. Enter or
 * a click outside (anything that takes the focus away) keeps the text,
 * Escape drops it. The text is its own, so an update from another window
 * does not overwrite what is being typed.
 *
 * `onfocusout` is written in lower case on purpose: the Preact the browser
 * loads (public/lib) never fires `onFocusOut` in Chrome.
 */
export function InlineEdit({
  value,
  label,
  placeholder,
  className = '',
  inputMode,
  onCommit,
  onCancel,
  ...rest
}) {
  const ref = useRef(null)
  const [text, setText] = useState(value)
  // Escape closes the field; the blur that follows must not save it.
  const cancelled = useRef(false)
  useLayoutEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])
  return html`<input
    ref=${ref}
    class=${`field ${className}`}
    aria-label=${label}
    placeholder=${placeholder}
    inputmode=${inputMode}
    autocomplete="off"
    value=${text}
    onInput=${(e) => setText(e.target.value)}
    onfocusout=${(e) => !cancelled.current && onCommit(e.target.value)}
    onKeyDown=${(e) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        e.target.blur()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        cancelled.current = true
        onCancel()
      }
    }}
    ...${rest}
  />`
}

/** A value shown as a label; a click edits it. */
function EditLabel({
  text,
  blank,
  label,
  tooltip = label,
  className = '',
  onEdit,
  ...rest
}) {
  const hover = useTooltipHandlers(tooltip)
  return html`<button
    type="button"
    class=${`label ${className}${text === '' ? ' blank' : ''}`}
    ...${hover}
    aria-label=${label}
    onClick=${onEdit}
    ...${rest}
  >
    ${text === '' ? blank : text}
  </button>`
}

/** The most copies the Add form adds at once. */
const MAX_ADD_COUNT = 20

/**
 * The form for a creature joining: from the menu (name and HP typed in) or
 * from a card (HP from the card). Count adds that many copies. There is no
 * initiative: a new row goes to the end, and Start encounter sorts it once
 * its initiative is typed.
 */

function AddForm({ isOpen, card, onAdd, onClose }) {
  const [name, setName] = useState('')
  const [hp, setHp] = useState('')
  const [count, setCount] = useState('1')
  const [problem, setProblem] = useState(null)
  const form = useRef(null)

  // Fresh fields each time it opens, before anything can be typed.
  useLayoutEffect(() => {
    if (!isOpen) return
    setName(card?.name ?? '')
    setHp(numberText(card ? cardHp(card) : null))
    setCount('1')
    setProblem(null)
  }, [isOpen, card])

  // Reads the fields themselves: Enter can come before the last keystroke
  // has rendered.
  const field = (id, typed) =>
    form.current?.querySelector(`#${id}`)?.value ?? typed

  const submit = () => {
    const typedName = field('combat-add-name', name)
    const typedHp = parseNumber(field('combat-add-hp', hp), true)
    if (!card && !typedName.trim())
      return setProblem('Give the creature a name.')
    if (typedHp === undefined || (typedHp !== null && typedHp < 0))
      return setProblem('HP is a whole number.')
    const typedCount = parseNumber(field('combat-add-count', count), true)
    if (
      typedCount === undefined ||
      typedCount === null ||
      typedCount < 1 ||
      typedCount > MAX_ADD_COUNT
    )
      return setProblem(`Count is a whole number from 1 to ${MAX_ADD_COUNT}.`)
    onAdd({
      name: typedName.trim(),
      hp: typedHp,
      count: typedCount,
    })
  }

  return html`<${Modal}
    isOpen=${isOpen}
    onClose=${onClose}
    title=${card ? `Add ${card.name}` : 'Add a creature'}
    size="small"
    footer=${html`<${HorizontalLayout} gap="small" justifyContent="flex-end">
      <${Button} type="button" size="small" color="secondary" onClick=${onClose}
        >Cancel<//
      >
      <${Button}
        type="button"
        size="small"
        color="primary"
        data-confirm="add"
        onClick=${submit}
        >Add<//
      >
    <//>`}
  >
    <div
      ref=${form}
      data-add-form
      onKeyDown=${(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          submit()
        }
      }}
    >
      <div
        class=${css`
          display: flex;
          flex-wrap: wrap;
          gap: ${currentTheme.value.spacing.small.gap};
        `}
      >
        ${
          !card &&
          html`<${Input}
            label="Name"
            id="combat-add-name"
            size="small"
            value=${name}
            autoFocus
            onInput=${(e) => setName(e.target.value)}
          />`
        }
        <${Input}
          label="HP"
          id="combat-add-hp"
          size="small"
          widthScale="compact"
          inputMode="numeric"
          value=${hp}
          onInput=${(e) => setHp(e.target.value)}
        />
        <${Input}
          label="Count"
          id="combat-add-count"
          size="small"
          widthScale="compact"
          inputMode="numeric"
          autoFocus=${Boolean(card)}
          value=${count}
          onInput=${(e) => setCount(e.target.value)}
        />
      </div>
      <${ErrorPanel} error=${problem} />
    </div>
  <//>`
}

/**
 * @param {{ links?: object, onDropTarget?: (target: object|null) => void }} props
 *   `onDropTarget` takes a card dropped on the "Add a creature…" row: a Card
 *   Grid card or a Rules and Homebrews result, as `{ kind, path }`
 */
export function InitiativePanel({ links = linkActions, onDropTarget }) {
  const theme = currentTheme.value
  const [combat, setCombat] = useState(null)
  const party = useStore(partyStore)
  // The value being edited in place: `{ id, field }`, field one of
  // 'initiative', 'name' and 'notes'.
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState(null)
  const [ending, setEnding] = useState(false)
  const [adding, setAdding] = useState(false)
  const request = useStore(addRequest)
  // The entry the condition picker adds to, by id.
  const [picking, setPicking] = useState(null)
  // The open Items or Spells popup: `{ id, kind, x, y, button }`.
  const [usesOpen, setUsesOpen] = useState(null)
  const [dragging, setDragging] = useState(null)
  // Where a dragged row would land: `{ id, side: 'before'|'after' }`.
  const [drop, setDrop] = useState(null)
  const latest = useRef(null)
  latest.current = combat

  useEffect(() => {
    let live = true
    fetchCombat()
      .then((state) => live && setCombat(state))
      .catch((err) => live && setError(err.message))
    // The party decides the PC rows; while it cannot load they stay as is.
    fetchParty().catch(() => {})
    const stop = watchCombat((state) => live && setCombat(state))
    // A card added from its menu that could not join says why here.
    if (combatProblem.value) setError(combatProblem.value)
    const stopProblems = combatProblem.subscribe(
      (problem) => live && problem && setError(problem),
    )
    return () => {
      live = false
      stop()
      stopProblems()
    }
  }, [])

  /** Applies `change` to the latest state, shows it and saves it. */
  const apply = async (change) => {
    if (!latest.current) return
    const next = change(latest.current)
    if (next === latest.current) return
    latest.current = next
    setCombat(next)
    try {
      await saveCombat(next)
      setError(null)
    } catch (err) {
      setError(err.message)
    }
  }

  // Party rows follow the party, PCs and NPCs: a new member joins (at the
  // end during an encounter), one who left goes, a renamed one is renamed.
  useEffect(() => {
    if (combat && Array.isArray(party?.members))
      apply((state) => syncParty(state, party.members))
  }, [combat, party])

  /** Applies `change` to one entry; returning the entry itself changes nothing. */
  const changeEntry = (id, change) =>
    apply((state) => {
      const current = state.entries.find((e) => e.id === id)
      if (!current) return state
      const fields = change(current)
      return fields === current ? state : updateEntry(state, id, fields)
    })

  const edit = (entry, field) => setEditing({ id: entry.id, field })
  const isEditing = (entry, field) =>
    editing?.id === entry.id && editing.field === field
  const stopEditing = () => setEditing(null)

  /** Keeps an edited value; one that does not fit leaves the old one. */
  const commit = (entry, field, text) => {
    stopEditing()
    if (field === 'initiative') {
      const value = parseNumber(text, false)
      if (value === undefined) return
      // Every copy of the creature takes the same initiative.
      apply((state) => shareInitiative(state, entry.id, value))
    } else if (field === 'name') {
      const name = text.trim()
      if (!name) return
      // Names stay unique: a name another row has gets a number.
      apply((state) => {
        const current = state.entries.find((e) => e.id === entry.id)
        if (!current || current.name === name) return state
        const others = {
          ...state,
          entries: state.entries.filter((e) => e.id !== entry.id),
        }
        return updateEntry(state, entry.id, {
          name: uniqueEntryName(others, name),
        })
      })
    } else if (field === 'notes') {
      const notes = text.trim()
      changeEntry(entry.id, (current) =>
        notes === current.notes ? current : { notes },
      )
    }
  }

  /** The field that edits `field` of `entry` in place. */
  const inlineEdit = (entry, field, props) =>
    html`<${InlineEdit}
      key=${`${entry.id}-${field}`}
      onCommit=${(text) => commit(entry, field, text)}
      onCancel=${stopEditing}
      ...${props}
    />`

  // An Elite or Weak entry opens its card with the same adjustment.
  const openCard = (entry) =>
    links.viewTarget(cardTarget(entry.card, entry.adjustment), {
      title: cardTitle(entry.card, entry.adjustment),
    })

  // A library creature's entry opens its stat block, adjusted the same way.
  const openRules = (entry) =>
    links.viewTarget(
      rulesTarget(rulesHref(entry.rules, { adjustment: entry.adjustment })),
    )

  /**
   * The HP pop-up: damage to take off (a minus number heals), or the HP
   * itself when it is blank.
   */
  const askHp = (entry, event) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const blank = !Number.isInteger(entry.hp) && !Number.isInteger(entry.maxHp)
    showNumberPrompt({
      x: rect.right,
      y: rect.bottom + 2,
      align: 'right',
      signed: !blank,
      label: blank ? 'Set HP' : 'Apply Damage',
      placeholder: blank ? 'HP' : 'Damage',
      onSubmit: (value) =>
        changeEntry(entry.id, (current) =>
          blank
            ? { hp: Math.max(0, value), maxHp: Math.max(0, value) }
            : { hp: adjustHp(current, -value).hp },
        ),
    })
  }

  /** Opens an entry's Items or Spells popup under its button, or closes it. */
  const toggleUses = (entry, kind, button) => {
    if (usesOpen?.id === entry.id && usesOpen.kind === kind)
      return setUsesOpen(null)
    const rect = button.getBoundingClientRect()
    setUsesOpen({
      id: entry.id,
      kind,
      x: rect.left,
      y: rect.bottom + 2,
      button,
    })
  }

  /** A use's rules entry (a spell at the rank it is cast at), beside the panel. */
  const showUseRules = (use) =>
    links.viewTarget(rulesTarget(use.id), { placement: 'beside' })

  /** A use's own menu: one more, one fewer, or the number typed. */
  const useMenu = (entry, index, x, y) => {
    const use = entry.uses[index]
    if (!use) return
    const items = [
      {
        id: 'add',
        label: `Add one (${use.count + 1})`,
        icon: 'plus',
        run: () =>
          changeEntry(entry.id, (e) => ({ uses: changeUseCount(e, index, 1) })),
      },
    ]
    if (use.count > 0)
      items.push({
        id: 'subtract',
        label: `Subtract one (${use.count - 1})`,
        icon: 'minus',
        run: () =>
          changeEntry(entry.id, (e) => ({
            uses: changeUseCount(e, index, -1),
          })),
      })
    items.push({
      id: 'set',
      label: 'Set the number…',
      icon: 'edit',
      run: () =>
        showNumberPrompt({
          x,
          y,
          label: `${use.label} for ${entry.name}`,
          placeholder: String(use.count),
          onSubmit: (number) =>
            changeEntry(entry.id, (e) => ({
              uses: setUseCount(e, index, number),
            })),
        }),
    })
    showContextMenu({ x, y, items })
  }

  /** A library condition's rules, at its number, beside the panel. */
  const showConditionRules = (condition) =>
    links.viewTarget(rulesTarget(conditionHref(condition)), {
      placement: 'beside',
      title: currentConditionName(condition),
    })

  /** A condition's own menu: its number and taking it off. */
  const conditionMenu = (entry, condition, x, y) => {
    const key = conditionKey(condition)
    const loaded = conditionEntries.value.get(condition.id)
    const label = conditionLabel(condition, loaded)
    const name = currentConditionName(condition)
    const value = condition.value
    const items = []
    items.push({
      id: 'raise',
      label: `Raise to ${label} ${Number.isInteger(value) ? value + 1 : 1}`,
      icon: 'plus',
      run: () => changeEntry(entry.id, (e) => raiseCondition(e, key)),
    })
    if (Number.isInteger(value) && value > 0)
      items.push({
        id: 'lower',
        label: `Lower to ${label} ${value - 1}`,
        icon: 'minus',
        run: () => changeEntry(entry.id, (e) => lowerCondition(e, key)),
      })
    items.push({
      id: 'set',
      label: 'Set the number…',
      icon: 'edit',
      run: () =>
        showNumberPrompt({
          x,
          y,
          label: `${label} for ${entry.name}`,
          placeholder: Number.isInteger(value) ? String(value) : '0',
          onSubmit: (number) =>
            changeEntry(entry.id, (e) =>
              setConditionValue(e, key, Math.max(0, number)),
            ),
        }),
    })
    items.push({
      id: 'remove',
      label: `Remove ${name}`,
      icon: 'x',
      dividerBefore: true,
      run: () => changeEntry(entry.id, (e) => removeCondition(e, key)),
    })
    showContextMenu({ x, y, items })
  }

  const rowMenu = (entry) => {
    const items = []
    if (entry.card)
      items.push({
        id: 'card',
        label: 'Show the homebrew',
        icon: 'file-detail',
        run: () => openCard(entry),
      })
    if (entry.rules)
      items.push({
        id: 'rules',
        label: 'Show the stat block',
        icon: 'file-detail',
        run: () => openRules(entry),
      })
    items.push({
      id: 'add-condition',
      label: 'Add a condition…',
      icon: 'plus',
      run: () => setPicking(entry.id),
    })
    // A party row is renamed and removed in the Party panel.
    const creature = !isPartyEntry(entry)
    if (creature)
      items.push({
        id: 'rename',
        label: 'Rename',
        icon: 'edit',
        run: () => edit(entry, 'name'),
      })

    if (creature)
      items.push({
        id: 'remove',
        label: `Remove ${entry.name}`,
        icon: 'trash',
        dividerBefore: true,
        run: () => apply((state) => removeEntry(state, entry.id)),
      })
    return items
  }

  const openRowMenu = (entry, x, y, align = 'left') =>
    showContextMenu({ x, y, align, items: rowMenu(entry) })

  const encounterMenu = () => {
    const state = latest.current
    const items = [
      {
        id: 'add',
        label: 'Add a creature…',
        icon: 'plus',
        run: () => setAdding(true),
      },
    ]
    if (state?.active)
      items.push({
        id: 'end',
        label: 'End encounter…',
        icon: 'stop',
        dividerBefore: true,
        run: () => setEnding(true),
      })
    else if (state?.entries.length)
      items.push({
        id: 'start',
        label: 'Start encounter',
        icon: 'play',
        dividerBefore: true,
        run: () => apply(startCombat),
      })
    return items
  }

  /**
   * Moves the dragged row into the slot of the row with `id` (or to the
   * end, with no `id`): moving down it goes after that row, moving up before
   * it, as cards do in the Card Grid.
   */
  const dropRow = (dragged, id) =>
    apply((state) => {
      const from = state.entries.findIndex((x) => x.id === dragged)
      if (from === -1) return state
      if (!id) return moveEntryTo(state, dragged, state.entries.length)
      const at = state.entries.findIndex((x) => x.id === id)
      if (at === -1 || at === from) return state
      return moveEntryTo(state, dragged, at > from ? at + 1 : at)
    })

  /**
   * The empty row after the last: a dropped row moves last; a dropped
   * creature or homebrew joins (asking how many); a click adds a creature.
   */
  const endRow = html`<button
    type="button"
    class="row-end"
    data-row-end
    data-drop=${drop?.id === END ? 'over' : undefined}
    onClick=${() => setAdding(true)}
    onDragOver=${(e) => {
      const row = isRowDrag(e)
      if (!row && !isJoinDrag(e)) return
      e.preventDefault()
      e.dataTransfer.dropEffect = row ? 'move' : 'copy'
      if (drop?.id !== END) setDrop({ id: END })
    }}
    onDragLeave=${(e) => {
      if (!e.currentTarget.contains(e.relatedTarget))
        setDrop((d) => (d?.id === END ? null : d))
    }}
    onDrop=${(e) => {
      if (isRowDrag(e)) {
        e.preventDefault()
        const id = e.dataTransfer.getData(ROW_DRAG_TYPE)
        setDrop(null)
        setDragging(null)
        dropRow(id, null)
      } else if (isJoinDrag(e)) {
        e.preventDefault()
        setDrop(null)
        onDropTarget?.(droppedCardTarget(e))
      }
    }}
  >
    Add a creature…
  </button>`

  // A card from the Card Grid or a Rules and Homebrews result; a Rule
  // result goes to the Rulebook.
  const isJoinDrag = (event) =>
    Boolean(onDropTarget) && isAnyCardDrag(event) && !isRulebookDrag(event)

  const isRowDrag = (event) =>
    [...(event.dataTransfer?.types ?? [])].includes(ROW_DRAG_TYPE)

  // The entry whose Items or Spells popup is open, read live, so a change
  // shows in it at once; the popup closes when the entry leaves.
  const usesEntry = usesOpen
    ? (combat?.entries.find((e) => e.id === usesOpen.id) ?? null)
    : null

  if (combat === null) {
    return html`<div class=${panelClass(theme)} data-initiative-panel>
      ${
        error
          ? html`<${ErrorPanel} error=${error} />`
          : html`<${Caption}>Loading the encounter…<//>`
      }
    </div>`
  }

  const { entries, active } = combat
  const addingCard = request?.card ?? null

  /**
   * What a click on a row's name does: shows its card, or its library stat
   * block, in the Card Grid; null when it has neither (the click does
   * nothing). Renaming is in the row menu.
   */
  const nameAction = (entry) => {
    if (entry.card)
      return {
        label: `Show ${entry.name}'s homebrew`,
        run: () => openCard(entry),
      }
    if (entry.rules)
      return {
        label: `Show ${entry.name}'s stat block`,
        run: () => openRules(entry),
      }
    return null
  }

  const row = (entry, index) => {
    const current = active && index === combat.turn
    const down = Number.isInteger(entry.hp) && entry.hp <= 0
    const shown = nameAction(entry)
    return html`<div
      class="row entry"
      role="row"
      key=${entry.id}
      data-entry=${entry.name}
      data-current=${current || undefined}
      data-down=${down || undefined}
      data-active-encounter=${active || undefined}
      data-dragging=${dragging === entry.id || undefined}
      data-drop=${drop?.id === entry.id ? 'over' : undefined}
      aria-current=${current ? 'true' : undefined}
      onPointerDown=${(e) => {
        e.currentTarget.draggable = !e.target.closest?.(ROW_CONTROLS)
      }}
      onDragStart=${(e) => {
        e.dataTransfer.setData(ROW_DRAG_TYPE, entry.id)
        e.dataTransfer.effectAllowed = 'move'
        setDragging(entry.id)
      }}
      onDragEnd=${() => {
        setDragging(null)
        setDrop(null)
      }}
      onDragOver=${(e) => {
        if (!isRowDrag(e)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        // A row over itself shows nothing: dropping it there changes nothing.
        const over = dragging === entry.id ? null : entry.id
        if (drop?.id !== over) setDrop(over ? { id: over } : null)
      }}
      onDragLeave=${(e) => {
        if (!e.currentTarget.contains(e.relatedTarget))
          setDrop((d) => (d?.id === entry.id ? null : d))
      }}
      onDrop=${(e) => {
        if (!isRowDrag(e)) return
        e.preventDefault()
        const id = e.dataTransfer.getData(ROW_DRAG_TYPE)
        setDrop(null)
        setDragging(null)
        dropRow(id, entry.id)
      }}
      onClick=${(e) => {
        if (!active || e.target.closest?.(ROW_CONTROLS)) return
        apply((state) => turnTo(state, entry.id))
      }}
      onContextMenu=${(e) => {
        if (e.target.closest?.('input')) return
        e.preventDefault()
        openRowMenu(entry, e.clientX, e.clientY)
      }}
    >
      ${
        active &&
        html`<span
          class="marker"
          role="cell"
          aria-label=${current ? 'Current turn' : undefined}
        >
          ${current && html`<${Icon} name="chevron-right" size="16px" />`}
        </span>`
      }
      ${
        !active &&
        html`<span role="cell">
          ${
            isEditing(entry, 'initiative')
              ? inlineEdit(entry, 'initiative', {
                  value: numberText(entry.initiative),
                  label: `Initiative for ${entry.name}`,
                  placeholder: 'Init',
                  className: 'number',
                  inputMode: 'decimal',
                  'data-initiative': true,
                })
              : html`<${EditLabel}
                  className="number"
                  text=${numberText(entry.initiative)}
                  blank="Init"
                  label=${`Initiative for ${entry.name}`}
                  data-initiative-label
                  onEdit=${() => edit(entry, 'initiative')}
                />`
          }
        </span>`
      }
      <span class="name" role="cell" data-name>
        ${
          isPartyEntry(entry)
            ? html`${
                  shown
                    ? html`<${EditLabel}
                        text=${entry.name}
                        label=${shown.label}
                        className="static show"
                        data-name-label
                        onEdit=${shown.run}
                      />`
                    : html`<span class="label static">${entry.name}</span>`
                }<span class="kind"
                  >${entry.kind === 'pc' ? 'PC' : 'NPC'}</span
                >`
            : isEditing(entry, 'name')
              ? inlineEdit(entry, 'name', {
                  value: entry.name,
                  label: `Name of ${entry.name}`,
                  placeholder: 'Name',
                  'data-name-field': true,
                })
              : html`<${EditLabel}
                  text=${entry.name}
                  label=${shown?.label ?? entry.name}
                  tooltip=${shown?.label ?? null}
                  className=${shown ? 'show' : 'static'}
                  data-name-label
                  onEdit=${shown?.run}
                />`
        }
      </span>
      <span class="hp" role="cell">
        <button
          type="button"
          class=${`label number${Number.isInteger(entry.hp) ? '' : ' blank'}`}
          data-hp
          aria-label=${`HP of ${entry.name}: apply damage`}
          aria-haspopup="dialog"
          onClick=${(e) => askHp(entry, e)}
        >
          ${Number.isInteger(entry.hp) ? entry.hp : active ? '—' : 'HP'}
        </button>
      </span>
      <span role="cell">
        <${Tool}
          label=${`More for ${entry.name}`}
          icon="dots-horizontal"
          data-row-menu
          aria-haspopup="menu"
          onClick=${(e) => {
            const rect = e.currentTarget.getBoundingClientRect()
            openRowMenu(entry, rect.right, rect.bottom + 2, 'right')
          }}
        />
      </span>
      <span role="cell">
        ${
          !isPartyEntry(entry) &&
          html`<${Tool}
            label=${`Remove ${entry.name}`}
            icon="trash"
            data-remove
            onClick=${() => apply((state) => removeEntry(state, entry.id))}
          />`
        }
      </span>
      ${html`<div class="second" role="cell" data-second>
        <${ConditionsLine}
          entry=${entry}
          onShow=${showConditionRules}
          onMenu=${(condition, x, y) => conditionMenu(entry, condition, x, y)}
        />
        <${UsesButtons}
          entry=${entry}
          open=${usesOpen?.id === entry.id ? usesOpen.kind : null}
          onOpen=${(kind, button) => toggleUses(entry, kind, button)}
        />
        ${
          isEditing(entry, 'notes')
            ? inlineEdit(entry, 'notes', {
                value: entry.notes,
                label: `Notes for ${entry.name}`,
                placeholder: 'Notes',
                className: 'notes-field',
                'data-notes-field': true,
              })
            : html`<${EditLabel}
                className="notes"
                text=${entry.notes}
                blank="Notes"
                label=${`Edit notes for ${entry.name}`}
                data-notes
                onEdit=${() => edit(entry, 'notes')}
              />`
        }
      </div>`}
    </div>`
  }

  return html`<div
    class=${panelClass(theme)}
    data-initiative-panel
    data-pre-encounter=${!active || undefined}
  >
    <${PanelActions} label="Encounter actions">
      ${
        active
          ? html`<${Button}
              type="button"
              size="small"
              color="primary"
              icon="chevron-right"
              data-next
              onClick=${() => apply(nextTurn)}
              >Next turn<//
            >`
          : html`<${Button}
              type="button"
              size="small"
              color="primary"
              icon="play"
              data-start
              disabled=${entries.length === 0}
              onClick=${() => apply(startCombat)}
              >Start encounter<//
            >`
      }
      <${PanelMenuButton}
        label="Encounter menu"
        items=${encounterMenu}
        data-encounter-menu
      />
    <//>
    <${ErrorPanel} error=${error} />
    ${
      entries.length === 0
        ? html`<${Caption} data-empty
              >Nobody is here yet. Party members join from the Party panel. Add
              a creature from the menu, drop a creature or homebrew below, or
              use Join encounter in its menu.<//
            >
            ${endRow}`
        : html`<div
            class="table"
            role="table"
            aria-label="Initiative"
            style=${{ '--columns': active ? COLUMNS_DURING : COLUMNS_BEFORE }}
          >
            <div class="row head" role="row">
              ${
                active &&
                html`<span role="columnheader" aria-label="Turn"></span>`
              }
              ${
                !active &&
                html`<span role="columnheader" class="number">Init</span>`
              }
              <span role="columnheader" class="name">Name</span>
              <span role="columnheader" class="hp">HP</span>
              <span role="columnheader" aria-label="Menu"></span>
              <span role="columnheader" aria-label="Remove"></span>
            </div>
            ${entries.map(row)}
            <div class="row end-slot">${endRow}</div>
          </div>`
    }
    <${ConditionPicker}
      isOpen=${picking !== null}
      who=${entries.find((entry) => entry.id === picking)?.name ?? ''}
      onClose=${() => setPicking(null)}
      onPick=${(condition) => {
        const who = picking
        setPicking(null)
        changeEntry(who, (e) => setCondition(e, condition))
      }}
    />
    <${AddForm}
      isOpen=${adding || addingCard !== null}
      card=${addingCard}
      onClose=${() => {
        setAdding(false)
        addRequest.value = null
      }}
      onAdd=${({ name, hp, count }) => {
        const card = addingCard
        const rules = request?.rules ?? ''
        setAdding(false)
        addRequest.value = null
        // Copies share the name and are told apart by a token in their
        // notes. With no initiative they go to the end of the list.
        apply((state) =>
          addCopies(
            state,
            {
              ...(card ? entryFromCard(state, card, { rules }) : { name }),
              hp,
              maxHp: hp,
            },
            count,
          ),
        )
      }}
    />
    <${Modal}
      isOpen=${ending}
      onClose=${() => setEnding(false)}
      title="End the encounter?"
      size="small"
      footer=${html`<${HorizontalLayout} gap="small" justifyContent="flex-end">
        <${Button}
          type="button"
          size="small"
          color="secondary"
          onClick=${() => setEnding(false)}
          >Keep going<//
        >
        <${Button}
          type="button"
          size="small"
          color="danger"
          data-confirm="end"
          onClick=${() => {
            setEnding(false)
            apply(endCombat)
          }}
          >End encounter<//
        >
      <//>`}
    >
      <p>
        Everyone but the party leaves the list, and the party's initiative is
        cleared for the next encounter.
      </p>
    <//>
    ${
      usesEntry &&
      html`<${UsesPanel}
        key=${`${usesOpen.id}:${usesOpen.kind}`}
        entry=${usesEntry}
        kind=${usesOpen.kind}
        x=${usesOpen.x}
        y=${usesOpen.y}
        exempt=${() => usesOpen.button}
        onClose=${() => setUsesOpen(null)}
        onShow=${showUseRules}
        onMenu=${(index, x, y) => useMenu(usesEntry, index, x, y)}
      />`
    }
  </div>`
}
