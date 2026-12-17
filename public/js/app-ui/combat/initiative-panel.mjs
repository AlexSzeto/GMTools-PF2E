// The Initiative panel: the GM's view of an encounter, as a compact table
// with one row per combatant (two when it has conditions, uses or notes).
// It follows the server's combat stream, so a second window stays in step,
// and saves every change as the whole state.
//
// Before the encounter the table has an Init column to type initiative in;
// Start encounter sorts by it and hides the column. Names are labels (each
// row comes from a party member, a card or the Add a creature form); HP
// opens a small number pop-up; rows reorder by dragging; the rest is in the
// encounter menu and each row's menu.
import { html } from 'htm/preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Checkbox } from '../../custom-ui/io/checkbox.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Icon } from '../../custom-ui/layout/icon.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { cardHp } from '../../shared/card-format.mjs'
import {
  adjustHp,
  endCombat,
  entryFromCard,
  insertEntry,
  lowerCondition,
  moveEntryTo,
  newEntry,
  nextTurn,
  removeCondition,
  removeEntry,
  setCondition,
  startCombat,
  syncParty,
  turnTo,
  uniqueEntryName,
  updateEntry,
} from '../../shared/combat-format.mjs'
import { cardTarget, fetchCard } from '../cards/card-api.mjs'
import {
  endReferenceDrag,
  isReferenceDrag,
  readReferenceDrag,
} from '../cards/reference-drag.mjs'
import { fetchParty, partyStore } from '../party/party-api.mjs'
import { rulesTarget } from '../rules/rules-api.mjs'
import { rulesTitle } from '../rules/rules-view.mjs'
import {
  ConditionPicker,
  ConditionsLine,
  conditionNames,
} from './conditions.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { dropAreaBorder } from '../workspace/drop-area.mjs'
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

/** The drag data type for a row being moved. */
export const ROW_DRAG_TYPE = 'application/x-dm-tools-combat-row'

/** What a press starts or uses, rather than a drag or a turn jump. */
const ROW_CONTROLS = 'input, button, a, label, [data-notes]'

/** The table's columns before the encounter (with Init) and during it. */
const COLUMNS_BEFORE =
  '1.25em 3.5em minmax(0, 1fr) 3.5em 2.25em 2.25em 1.75em 1.75em'
const COLUMNS_DURING = '1.25em minmax(0, 1fr) 3.5em 2.25em 2.25em 1.75em 1.75em'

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
    min-height: 100%;
    box-sizing: border-box;
    font-size: ${theme.typography.fontSize.medium};
    /* A card dragged over the panel joins the fight. */
    border: ${dropAreaBorder(theme, false)};
    &[data-drop-over] {
      border: ${dropAreaBorder(theme, true)};
    }
    & .table {
      display: flex;
      flex-direction: column;
    }
    & .row {
      display: grid;
      grid-template-columns: var(--columns);
      align-items: center;
      column-gap: ${theme.spacing.small.gap};
      padding: 2px ${theme.spacing.tiny.gap};
      /* As wide as a drop line, so showing one moves nothing. */
      border-top: ${dropAreaBorder(theme, false)};
      border-bottom: ${dropAreaBorder(theme, false)};
      box-shadow: inset 0 1px 0 ${theme.colors.border.secondary};
    }
    & .row[data-drop='before'] {
      border-top: ${dropAreaBorder(theme, true)};
    }
    & .row[data-drop='after'] {
      border-bottom: ${dropAreaBorder(theme, true)};
    }
    & .head {
      box-shadow: none;
      font-size: ${theme.typography.fontSize.small};
      color: ${quiet};
      font-weight: ${theme.typography.fontWeight.bold};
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
    & .name button {
      padding: 0;
      border: none;
      background: none;
      font: inherit;
      color: ${theme.colors.text.primary};
      text-decoration: underline;
      text-decoration-color: ${theme.colors.border.secondary};
      text-underline-offset: 2px;
      cursor: pointer;
    }
    & .name button:hover {
      text-decoration-color: currentColor;
    }
    & .kind {
      margin-left: ${theme.spacing.small.gap};
      font-size: ${theme.typography.fontSize.small};
      color: ${quiet};
    }
    & .number,
    & .hp {
      font-variant-numeric: tabular-nums;
      text-align: right;
    }
    & .field {
      width: 100%;
      box-sizing: border-box;
      font: inherit;
      font-variant-numeric: tabular-nums;
      padding: 1px 4px;
      color: ${theme.colors.text.primary};
      background: ${theme.colors.background.secondary};
      border: 1px solid ${theme.colors.border.secondary};
      border-radius: ${theme.border.radius.small};
      outline: none;
    }
    & .field:focus {
      border-color: ${theme.colors.border.focus};
    }
    & .field::placeholder {
      color: ${quiet};
    }
    & .hp button {
      width: 100%;
      padding: 1px 4px;
      font: inherit;
      text-align: right;
      color: inherit;
      background: none;
      border: 1px solid transparent;
      border-radius: ${theme.border.radius.small};
      cursor: pointer;
    }
    & .hp button:hover,
    & .hp button:focus-visible {
      border-color: ${theme.colors.border.secondary};
      outline: none;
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
      grid-column: 2 / -1;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0 ${theme.spacing.medium.gap};
      font-size: ${theme.typography.fontSize.small};
      color: ${quiet};
    }
    & .second .notes {
      color: ${theme.colors.text.primary};
      cursor: text;
    }
    & .second .notes-field {
      flex: 1 1 12em;
    }
    & .use {
      display: inline-flex;
      align-items: center;
      gap: ${theme.spacing.tiny.gap};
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
  return html`<button
    type="button"
    class="tool"
    title=${label}
    aria-label=${label}
    onClick=${onClick}
    ...${rest}
  >
    <${Icon} name=${icon} size="16px" />
  </button>`
}

/** A number shown in a cell: a dash when blank, a sign when `signed`. */
function shown(value, signed = false) {
  if (!Number.isInteger(value)) return '—'
  return signed && value >= 0 ? `+${value}` : String(value)
}

/** The notes field of a row, focused as it opens. */
function NotesField({ name, text, onInput, onDone, onCancel }) {
  const ref = useRef(null)
  // Escape closes the field; a blur that follows must not save it.
  const cancelled = useRef(false)
  useEffect(() => ref.current?.focus(), [])
  return html`<input
    ref=${ref}
    class="field notes-field"
    data-notes-field
    placeholder="Notes"
    aria-label=${`Notes for ${name}`}
    value=${text}
    onInput=${(e) => onInput(e.target.value)}
    onFocusOut=${(e) => !cancelled.current && onDone(e.target.value)}
    onKeyDown=${(e) => {
      if (e.key === 'Enter') e.target.blur()
      if (e.key === 'Escape') {
        e.stopPropagation()
        cancelled.current = true
        onCancel()
      }
    }}
  />`
}

/**
 * The form for a creature joining: from the menu (name, initiative and HP
 * typed in) or from a card once the encounter has started (name and HP from
 * the card, initiative to type).
 */
function AddForm({ isOpen, card, active, onAdd, onClose }) {
  const [name, setName] = useState('')
  const [hp, setHp] = useState('')
  const [initiative, setInitiative] = useState('')
  const [problem, setProblem] = useState(null)
  const form = useRef(null)

  // Fresh fields each time it opens, before anything can be typed.
  useLayoutEffect(() => {
    if (!isOpen) return
    setName(card?.name ?? '')
    setHp(numberText(card ? cardHp(card) : null))
    setInitiative('')
    setProblem(null)
  }, [isOpen, card])

  // Reads the fields themselves: Enter can come before the last keystroke
  // has rendered.
  const field = (id, typed) =>
    form.current?.querySelector(`#${id}`)?.value ?? typed

  const submit = () => {
    const typedName = field('combat-add-name', name)
    const typedHp = parseNumber(field('combat-add-hp', hp), true)
    const typedInit = parseNumber(
      field('combat-add-initiative', initiative),
      false,
    )
    if (!card && !typedName.trim())
      return setProblem('Give the creature a name.')
    if (typedInit === undefined) return setProblem('Initiative is a number.')
    if (typedHp === undefined || (typedHp !== null && typedHp < 0))
      return setProblem('HP is a whole number.')
    onAdd({ name: typedName.trim(), hp: typedHp, initiative: typedInit })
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
          label="Initiative"
          id="combat-add-initiative"
          size="small"
          widthScale="compact"
          inputMode="decimal"
          value=${initiative}
          autoFocus=${Boolean(card)}
          onInput=${(e) => setInitiative(e.target.value)}
        />
        <${Input}
          label="HP"
          id="combat-add-hp"
          size="small"
          widthScale="compact"
          inputMode="numeric"
          value=${hp}
          onInput=${(e) => setHp(e.target.value)}
        />
      </div>
      ${
        active &&
        html`<${Caption}
          >It joins in initiative order; without one, at the end.<//
        >`
      }
      <${ErrorPanel} error=${problem} />
    </div>
  <//>`
}

/**
 * @param {{ links?: object }} props
 */
export function InitiativePanel({ links = linkActions }) {
  const theme = currentTheme.value
  const [combat, setCombat] = useState(null)
  const party = useStore(partyStore)
  // Initiative being typed, by entry id, until the field loses focus.
  const [drafts, setDrafts] = useState({})
  // The row whose notes are open, and the text so far: `{ id, text }`.
  const [notes, setNotes] = useState(null)
  const [error, setError] = useState(null)
  const [ending, setEnding] = useState(false)
  const [adding, setAdding] = useState(false)
  const request = useStore(addRequest)
  // The entry the condition picker adds to, by id.
  const [picking, setPicking] = useState(null)
  const [dragging, setDragging] = useState(null)
  // Where a dragged row would land: `{ id, side: 'before'|'after' }`.
  const [drop, setDrop] = useState(null)
  // Whether a card is being dragged over the panel.
  const [cardDrop, setCardDrop] = useState(false)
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

  // PC rows follow the party: a new member joins, one who left goes.
  useEffect(() => {
    if (combat && Array.isArray(party?.members))
      apply((state) => syncParty(state, party.members))
  }, [combat, party])

  const changeEntry = (id, change) =>
    apply((state) => {
      const current = state.entries.find((e) => e.id === id)
      return current ? updateEntry(state, id, change(current)) : state
    })

  // The field's own text: a blur can come before the typed draft renders.
  const commitInitiative = (entry, text) => {
    setDrafts(({ [entry.id]: _, ...rest }) => rest)
    const value = parseNumber(text, false)
    if (value === undefined || value === entry.initiative) return
    apply((state) => updateEntry(state, entry.id, { initiative: value }))
  }

  const commitNotes = (text) => {
    if (!notes) return
    const { id } = notes
    setNotes(null)
    changeEntry(id, () => ({ notes: text.trim() }))
  }

  const openCard = (entry) =>
    links.viewTarget(cardTarget(entry.card), { title: entry.card })

  /** The HP pop-up: a change (-5, +5), or the HP itself when it is blank. */
  const askHp = (entry, event) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const blank = !Number.isInteger(entry.hp) && !Number.isInteger(entry.maxHp)
    showNumberPrompt({
      x: rect.right,
      y: rect.bottom + 2,
      align: 'right',
      signed: !blank,
      label: blank ? `${entry.name}'s HP` : `Change ${entry.name}'s HP`,
      placeholder: blank ? 'HP' : '-5 or +5',
      hint: blank ? '' : 'Minus for damage, plus to heal.',
      onSubmit: (value) =>
        changeEntry(entry.id, (current) =>
          blank
            ? { hp: Math.max(0, value), maxHp: Math.max(0, value) }
            : { hp: adjustHp(current, value).hp },
        ),
    })
  }

  const rowMenu = (entry) => {
    const names = conditionNames(entry)
    const items = []
    if (entry.card)
      items.push({
        id: 'card',
        label: 'Show the card',
        icon: 'file-detail',
        run: () => openCard(entry),
      })
    items.push({
      id: 'add-condition',
      label: 'Add a condition…',
      icon: 'plus',
      run: () => setPicking(entry.id),
    })
    for (const condition of entry.conditions ?? []) {
      const name = names.get(condition.id)
      if (Number.isInteger(condition.value))
        items.push({
          id: `lower-${condition.id}`,
          label: `Lower ${name}`,
          icon: 'minus',
          run: () =>
            changeEntry(entry.id, (e) => lowerCondition(e, condition.id)),
        })
      items.push({
        id: `remove-${condition.id}`,
        label: `Remove ${name}`,
        icon: 'x',
        run: () =>
          changeEntry(entry.id, (e) => removeCondition(e, condition.id)),
      })
    }
    items.push({
      id: 'notes',
      label: entry.notes ? 'Edit notes' : 'Add notes',
      icon: 'edit',
      run: () => setNotes({ id: entry.id, text: entry.notes }),
    })
    if (entry.kind === 'npc')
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

  /** Where a dragged row would land on the row under the pointer. */
  const dropSide = (event) => {
    const rect = event.currentTarget.getBoundingClientRect()
    return event.clientY < rect.top + rect.height / 2 ? 'before' : 'after'
  }

  const isRowDrag = (event) =>
    [...(event.dataTransfer?.types ?? [])].includes(ROW_DRAG_TYPE)

  // A card dropped on the panel joins as Add to combat does: at the end
  // before the encounter, through the add form (for its initiative) during it.
  const cardOver = (event) => {
    if (!isReferenceDrag(event)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    setCardDrop(true)
  }
  const cardLeave = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setCardDrop(false)
  }
  const cardDropped = async (event) => {
    if (!isReferenceDrag(event)) return
    event.preventDefault()
    setCardDrop(false)
    const item = readReferenceDrag(event)
    endReferenceDrag()
    if (item?.kind !== 'card') return
    try {
      const card = await fetchCard(item.path)
      if (latest.current?.active) addRequest.value = { card }
      else
        await apply((state) => insertEntry(state, entryFromCard(state, card)))
    } catch (err) {
      setError(err.message)
    }
  }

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

  const row = (entry, index) => {
    const current = active && index === combat.turn
    const down = Number.isInteger(entry.hp) && entry.hp <= 0
    const editingNotes = notes?.id === entry.id
    const second =
      entry.uses.length > 0 ||
      (entry.conditions ?? []).length > 0 ||
      Boolean(entry.notes) ||
      editingNotes
    return html`<div
      class="row entry"
      role="row"
      key=${entry.id}
      data-entry=${entry.name}
      data-current=${current || undefined}
      data-down=${down || undefined}
      data-active-encounter=${active || undefined}
      data-dragging=${dragging === entry.id || undefined}
      data-drop=${drop?.id === entry.id ? drop.side : undefined}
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
        const side = dropSide(e)
        if (drop?.id !== entry.id || drop.side !== side)
          setDrop({ id: entry.id, side })
      }}
      onDragLeave=${(e) => {
        if (!e.currentTarget.contains(e.relatedTarget))
          setDrop((d) => (d?.id === entry.id ? null : d))
      }}
      onDrop=${(e) => {
        if (!isRowDrag(e)) return
        e.preventDefault()
        const id = e.dataTransfer.getData(ROW_DRAG_TYPE)
        const side = dropSide(e)
        setDrop(null)
        setDragging(null)
        apply((state) => {
          const at = state.entries.findIndex((x) => x.id === entry.id)
          if (at === -1) return state
          return moveEntryTo(state, id, side === 'before' ? at : at + 1)
        })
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
      <span
        class="marker"
        role="cell"
        aria-label=${current ? 'Current turn' : undefined}
      >
        ${current && html`<${Icon} name="chevron-right" size="16px" />`}
      </span>
      ${
        !active &&
        html`<span role="cell">
          <input
            class="field number"
            data-initiative
            inputmode="decimal"
            placeholder="Init"
            aria-label=${`Initiative for ${entry.name}`}
            value=${drafts[entry.id] ?? numberText(entry.initiative)}
            onInput=${(e) =>
              setDrafts((d) => ({ ...d, [entry.id]: e.target.value }))}
            onFocusOut=${(e) => commitInitiative(entry, e.target.value)}
            onKeyDown=${(e) => e.key === 'Enter' && e.target.blur()}
          />
        </span>`
      }
      <span class="name" role="cell" data-name>
        ${
          entry.card
            ? html`<button
                type="button"
                title="Show the card"
                onClick=${() => openCard(entry)}
              >
                ${entry.name}
              </button>`
            : entry.name
        }
        ${entry.kind === 'pc' && html`<span class="kind">PC</span>`}
      </span>
      <span class="hp" role="cell">
        <button
          type="button"
          data-hp
          aria-label=${`Change ${entry.name}'s HP`}
          aria-haspopup="dialog"
          onClick=${(e) => askHp(entry, e)}
        >
          ${Number.isInteger(entry.hp) ? entry.hp : '—'}
        </button>
      </span>
      <span class="number" role="cell" data-ac>${shown(entry.ac)}</span>
      <span class="number" role="cell" data-perception>
        ${shown(entry.perception, true)}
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
          entry.kind === 'npc' &&
          html`<${Tool}
            label=${`Remove ${entry.name}`}
            icon="trash"
            data-remove
            onClick=${() => apply((state) => removeEntry(state, entry.id))}
          />`
        }
      </span>
      ${
        second &&
        html`<div class="second" role="cell" data-second>
          <${ConditionsLine} entry=${entry} links=${links} />
          ${entry.uses.map(
            (use, i) =>
              html`<span class="use" key=${i} data-use=${i}
                ><${Checkbox}
                  size="tiny"
                  widthScale="auto"
                  id=${`combat-${entry.id}-use-${i}`}
                  label=${use.label}
                  checked=${use.used}
                  onChange=${(e) =>
                    changeEntry(entry.id, (target) => ({
                      uses: target.uses.map((u, j) =>
                        j === i ? { ...u, used: e.target.checked } : u,
                      ),
                    }))}
                />${
                  use.id &&
                  html`<${Tool}
                    label=${`Open ${rulesTitle(use.id)}`}
                    icon="info-circle"
                    onClick=${() => links.viewTarget(rulesTarget(use.id))}
                  />`
                }</span
              >`,
          )}
          ${
            editingNotes
              ? html`<${NotesField}
                  name=${entry.name}
                  text=${notes.text}
                  onInput=${(text) => setNotes({ id: entry.id, text })}
                  onDone=${commitNotes}
                  onCancel=${() => setNotes(null)}
                />`
              : entry.notes &&
                html`<span
                  class="notes"
                  data-notes
                  title="Edit notes"
                  onClick=${() => setNotes({ id: entry.id, text: entry.notes })}
                  >${entry.notes}</span
                >`
          }
        </div>`
      }
    </div>`
  }

  return html`<div
    class=${panelClass(theme)}
    data-initiative-panel
    data-drop-over=${cardDrop ? '' : undefined}
    ondragover=${cardOver}
    ondragleave=${cardLeave}
    ondrop=${cardDropped}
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
            >Nobody is here yet. Party members join from the Party panel. Add a
            creature from the menu, or a card with Add to combat in the card's
            menu.<//
          >`
        : html`<div
            class="table"
            role="table"
            aria-label="Initiative"
            style=${{ '--columns': active ? COLUMNS_DURING : COLUMNS_BEFORE }}
          >
            <div class="row head" role="row">
              <span role="columnheader" aria-label="Turn"></span>
              ${
                !active &&
                html`<span role="columnheader" class="number">Init</span>`
              }
              <span role="columnheader">Name</span>
              <span role="columnheader" class="hp">HP</span>
              <span role="columnheader" class="number">AC</span>
              <span role="columnheader" class="number" title="Perception"
                >Per</span
              >
              <span role="columnheader" aria-label="Menu"></span>
              <span role="columnheader" aria-label="Remove"></span>
            </div>
            ${entries.map(row)}
          </div>`
    }
    <${ConditionPicker}
      isOpen=${picking !== null}
      who=${entries.find((entry) => entry.id === picking)?.name ?? ''}
      onClose=${() => setPicking(null)}
      onPick=${(id, value) => {
        const who = picking
        setPicking(null)
        changeEntry(who, (e) => setCondition(e, id, value))
      }}
    />
    <${AddForm}
      isOpen=${adding || addingCard !== null}
      card=${addingCard}
      active=${active}
      onClose=${() => {
        setAdding(false)
        addRequest.value = null
      }}
      onAdd=${({ name, hp, initiative }) => {
        const card = addingCard
        setAdding(false)
        addRequest.value = null
        apply((state) => {
          const base = card
            ? entryFromCard(state, card)
            : newEntry({ name: uniqueEntryName(state, name) })
          return insertEntry(state, { ...base, hp, maxHp: hp, initiative })
        })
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
  </div>`
}
