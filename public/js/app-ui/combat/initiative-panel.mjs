// The Initiative panel: the GM's view of combat, laid out as a table. Each
// creature takes at most two lines under a header row: initiative, name,
// HP, damage and heal, AC and Perception on the first; conditions, uses
// and notes on the second. A row's other actions are in its ⋯ menu and its
// right-click menu. A card dropped on the panel joins the fight.
//
// The panel follows the server's combat stream, so a second window stays in
// step, and saves every change as the whole state. Text fields keep what
// the GM types until the field loses focus; buttons save at once.
import { html } from 'htm/preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Checkbox } from '../../custom-ui/io/checkbox.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Icon } from '../../custom-ui/layout/icon.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { cardPerception } from '../../shared/card-format.mjs'
import {
  addMembers,
  changeHp,
  endCombat,
  entryFromCard,
  entryPerception,
  lowerCondition,
  moveEntry,
  newEntry,
  nextTurn,
  previousTurn,
  removeCondition,
  removeEntry,
  rollForNpcs,
  setCondition,
  sortEntries,
  startCombat,
  uniqueEntryName,
  updateEntry,
} from '../../shared/combat-format.mjs'
import { cardTarget, fetchCard } from '../cards/card-api.mjs'
import {
  endReferenceDrag,
  isReferenceDrag,
  readReferenceDrag,
} from '../cards/reference-drag.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { dropAreaBorder } from '../workspace/drop-area.mjs'
import { fetchParty } from '../party/party-api.mjs'
import { rulesTarget } from '../rules/rules-api.mjs'
import { rulesTitle } from '../rules/rules-view.mjs'
import { ConditionPicker, ConditionsLine } from './conditions.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { PanelActions } from '../workspace/panel-actions.mjs'
import {
  combatProblem,
  fetchCombat,
  saveCombat,
  watchCombat,
} from './combat-api.mjs'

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

/**
 * The table's columns: turn marker, initiative, name, HP, damage and heal,
 * AC, Perception and the row menu. Below the narrowest it scrolls sideways.
 */
const COLUMNS = '1.5em 4.5em minmax(9em, 1fr) 8.5em 10.5em 4em 4em 2.5em'
const TABLE_MIN_WIDTH = '640px'

function panelClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 100%;
    min-height: 100%;
    box-sizing: border-box;
    border: ${dropAreaBorder(theme, false)};
    &[data-drop-over] {
      border: ${dropAreaBorder(theme, true)};
    }
    & .table {
      overflow-x: auto;
    }
    & .header,
    & .entry {
      display: grid;
      grid-template-columns: ${COLUMNS};
      column-gap: ${theme.spacing.small.gap};
      align-items: center;
      min-width: ${TABLE_MIN_WIDTH};
      padding: ${theme.spacing.tiny.padding} ${theme.spacing.small.padding};
      box-sizing: border-box;
    }
    & .header {
      color: ${theme.colors.text.secondary};
      font-size: 0.85em;
      font-weight: 600;
      border-bottom: ${theme.border.width} ${theme.border.style}
        ${theme.colors.border.secondary};
    }
    & .entry {
      row-gap: ${theme.spacing.tiny.gap};
      border-bottom: ${theme.border.width} ${theme.border.style}
        ${theme.colors.border.secondary};
      border-left: 4px solid transparent;
    }
    & .entry[data-current] {
      border-left-color: ${theme.colors.primary.highlight};
      background: ${theme.colors.background.tertiary};
    }
    & .entry[data-down] input[id$='-hp'] {
      color: ${theme.colors.danger.background};
    }
    & .cell {
      display: flex;
      align-items: center;
      gap: ${theme.spacing.tiny.gap};
      min-width: 0;
    }
    & .slash {
      color: ${theme.colors.text.secondary};
    }
    & .second {
      grid-column: 3 / -1;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: ${theme.spacing.small.gap} ${theme.spacing.medium.gap};
      min-width: 0;
    }
    & .second:empty {
      display: none;
    }
    & .notes {
      flex: 1 1 10em;
      min-width: 8em;
    }
    & .marker {
      color: ${theme.colors.primary.highlight};
    }
    & .uses {
      display: flex;
      flex-wrap: wrap;
      gap: ${theme.spacing.tiny.gap} ${theme.spacing.medium.gap};
    }
    & .use {
      display: inline-flex;
      align-items: center;
      gap: ${theme.spacing.tiny.gap};
    }
  `
}

/**
 * @param {{ links?: object }} props
 */
export function InitiativePanel({ links = linkActions }) {
  const theme = currentTheme.value
  const [combat, setCombat] = useState(null)
  // What the GM is typing, by `${id}:${field}`, until the field loses focus.
  const [drafts, setDrafts] = useState({})
  const [amounts, setAmounts] = useState({})
  const [error, setError] = useState(null)
  const [ending, setEnding] = useState(false)
  // The entry the condition picker adds to, by id.
  const [picking, setPicking] = useState(null)
  const [dropOver, setDropOver] = useState(false)
  const latest = useRef(null)
  latest.current = combat

  useEffect(() => {
    let live = true
    fetchCombat()
      .then((state) => live && setCombat(state))
      .catch((err) => live && setError(err.message))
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

  const addParty = async () => {
    try {
      const party = await fetchParty()
      await apply((state) => addMembers(state, party.members))
    } catch (err) {
      setError(err.message)
    }
  }

  /** NPCs without initiative roll d20 + Perception (from the card, or notes). */
  const rollNpcs = async () => {
    const waiting = latest.current.entries.filter(
      (entry) => entry.kind === 'npc' && entry.initiative === null,
    )
    const perception = new Map()
    await Promise.all(
      waiting
        .filter((entry) => entry.card && entryPerception(entry) === null)
        .map((entry) =>
          fetchCard(entry.card)
            .then((card) => perception.set(entry.id, cardPerception(card)))
            .catch(() => {}),
        ),
    )
    apply((state) =>
      rollForNpcs(
        state,
        (entry) => entryPerception(entry) ?? perception.get(entry.id) ?? null,
      ),
    )
  }

  const draftKey = (entry, field) => `${entry.id}:${field}`
  const shown = (entry, field, text) => drafts[draftKey(entry, field)] ?? text
  const dropDraft = (key) => setDrafts(({ [key]: _, ...rest }) => rest)

  /** Saves a typed field when it loses focus; a bad value goes back. */
  const commit = (entry, field) => {
    const key = draftKey(entry, field)
    const text = drafts[key]
    dropDraft(key)
    if (text === undefined) return
    if (field === 'name') {
      const name = text.trim()
      if (!name || name === entry.name) return
      const others = {
        entries: latest.current.entries.filter((e) => e.id !== entry.id),
      }
      apply((state) =>
        updateEntry(state, entry.id, { name: uniqueEntryName(others, name) }),
      )
      return
    }
    if (field === 'notes') {
      if (text !== entry.notes)
        apply((state) => updateEntry(state, entry.id, { notes: text }))
      return
    }
    const value = parseNumber(text, field !== 'initiative')
    if (value === undefined || value === entry[field]) return
    if (field === 'maxHp' && entry.hp === null) {
      apply((state) =>
        updateEntry(state, entry.id, { maxHp: value, hp: value }),
      )
      return
    }
    apply((state) => updateEntry(state, entry.id, { [field]: value }))
  }

  // A table cell's field: no label of its own (the header names it), so
  // it carries the name for screen readers.
  const field = (entry, name, label, text, inputMode, rest = {}) =>
    html`<${Input}
      aria-label=${label}
      id=${`combat-${entry.id}-${name}`}
      size="small"
      widthScale="full"
      inputMode=${inputMode}
      value=${shown(entry, name, text)}
      onInput=${(e) =>
        setDrafts((d) => ({ ...d, [draftKey(entry, name)]: e.target.value }))}
      onFocusOut=${() => commit(entry, name)}
      onKeyDown=${(e) => e.key === 'Enter' && e.target.blur?.()}
      ...${rest}
    />`

  /** Applies a condition change from combat-format to one entry. */
  const changeConditions = (id, change) =>
    apply((state) => {
      const current = state.entries.find((e) => e.id === id)
      return current ? updateEntry(state, id, change(current)) : state
    })

  const changeBy = (entry, sign) => {
    const amount = parseNumber(amounts[entry.id], true)
    if (!amount) return
    setAmounts(({ [entry.id]: _, ...rest }) => rest)
    apply((state) => {
      const current = state.entries.find((e) => e.id === entry.id)
      if (!current) return state
      return updateEntry(state, entry.id, changeHp(current, sign * amount))
    })
  }

  const button = (label, icon, onClick, rest = {}) =>
    html`<${Button}
      type="button"
      size="small"
      color="secondary"
      icon=${icon}
      onClick=${onClick}
      ...${rest}
      >${label}<//
    >`

  const iconButton = (title, icon, onClick, rest = {}) =>
    html`<${Button}
      type="button"
      size="small"
      color="secondary"
      icon=${icon}
      title=${title}
      aria-label=${title}
      onClick=${onClick}
      ...${rest}
    />`

  if (combat === null) {
    return html`<div class=${panelClass(theme)} data-initiative-panel>
      ${
        error
          ? html`<${ErrorPanel} error=${error} />`
          : html`<${Caption}>Loading combat…<//>`
      }
    </div>`
  }

  const entryRow = (entry, index) => {
    const current = combat.active && index === combat.turn
    const down = Number.isInteger(entry.hp) && entry.hp <= 0
    return html`<div
      class="entry"
      role="row"
      key=${entry.id}
      data-entry=${entry.name}
      data-current=${current || undefined}
      data-down=${down || undefined}
      onContextMenu=${(event) => {
        if (event.target.closest('input')) return
        event.preventDefault()
        rowMenu(entry, index, event.clientX, event.clientY)
      }}
    >
      <span
        class="cell marker"
        aria-label=${current ? 'Current turn' : undefined}
      >
        ${current && html`<${Icon} name="play" />`}
      </span>
      <span class="cell">
        ${field(
          entry,
          'initiative',
          'Init',
          numberText(entry.initiative),
          'decimal',
        )}
      </span>
      <span class="cell">
        ${field(
          entry,
          'name',
          'Name',
          entry.name,
          undefined,
          entry.card
            ? {
                buttonProps: {
                  icon: 'file-detail',
                  title: 'Show the card',
                  onClick: () => showCard(entry),
                },
              }
            : {},
        )}
      </span>
      <span class="cell">
        ${field(entry, 'hp', 'HP', numberText(entry.hp), 'numeric')}
        <span class="slash">/</span>
        ${field(entry, 'maxHp', 'Max HP', numberText(entry.maxHp), 'numeric')}
      </span>
      <span class="cell">
        <${Input}
          aria-label="Amount"
          id=${`combat-${entry.id}-amount`}
          size="small"
          widthScale="full"
          inputMode="numeric"
          value=${amounts[entry.id] ?? ''}
          onInput=${(e) =>
            setAmounts((a) => ({ ...a, [entry.id]: e.target.value }))}
          onKeyDown=${(e) => e.key === 'Enter' && changeBy(entry, 1)}
        />
        ${iconButton('Damage', 'minus', () => changeBy(entry, 1), {
          'data-damage': true,
        })}
        ${iconButton('Heal', 'heart', () => changeBy(entry, -1), {
          'data-heal': true,
        })}
      </span>
      <span class="cell">
        ${field(entry, 'ac', 'AC', numberText(entry.ac), 'numeric')}
      </span>
      <span class="cell">
        ${field(
          entry,
          'perception',
          'Perception',
          numberText(entryPerception(entry)),
          'numeric',
        )}
      </span>
      <span class="cell">
        ${iconButton(
          `More for ${entry.name}`,
          'dots-horizontal',
          (event) => {
            const box = event.currentTarget.getBoundingClientRect()
            rowMenu(entry, index, box.left, box.bottom)
          },
          { 'data-row-menu': true },
        )}
      </span>
      <div class="second">
        <${ConditionsLine}
          entry=${entry}
          links=${links}
          onAdd=${() => setPicking(entry.id)}
          onLower=${(id) =>
            changeConditions(entry.id, (e) => lowerCondition(e, id))}
          onRemove=${(id) =>
            changeConditions(entry.id, (e) => removeCondition(e, id))}
        />
        ${
          entry.uses.length > 0 &&
          html`<div class="uses" data-uses>
            ${entry.uses.map(
              (use, i) =>
                html`<span class="use" key=${i}
                  ><${Checkbox}
                    size="small"
                    widthScale="auto"
                    id=${`combat-${entry.id}-use-${i}`}
                    label=${use.label}
                    checked=${use.used}
                    onChange=${(e) =>
                      apply((state) => {
                        const target = state.entries.find(
                          (x) => x.id === entry.id,
                        )
                        if (!target) return state
                        const uses = target.uses.map((u, j) =>
                          j === i ? { ...u, used: e.target.checked } : u,
                        )
                        return updateEntry(state, entry.id, { uses })
                      })}
                  />${
                    use.id &&
                    iconButton(
                      `Open ${rulesTitle(use.id)}`,
                      'info-circle',
                      () => links.viewTarget(rulesTarget(use.id)),
                    )
                  }</span
                >`,
            )}
          </div>`
        }
        <span class="notes">
          ${field(entry, 'notes', 'Notes', entry.notes, undefined, {
            placeholder: 'Notes',
          })}
        </span>
      </div>
    </div>`
  }

  const showCard = (entry) =>
    links.viewTarget(cardTarget(entry.card), { title: entry.card })

  const rowMenu = (entry, index, x, y) => {
    const current = combat.active && index === combat.turn
    showContextMenu({
      x,
      y,
      items: [
        ...(entry.card
          ? [
              {
                id: 'show-card',
                label: 'Show the card',
                icon: 'file-detail',
                run: () => showCard(entry),
              },
            ]
          : []),
        {
          id: 'add-condition',
          label: 'Add a condition…',
          icon: 'plus',
          run: () => setPicking(entry.id),
        },
        ...(combat.active && !current
          ? [
              {
                id: 'make-current',
                label: 'Make current turn',
                icon: 'flag',
                run: () =>
                  apply((state) => {
                    const turn = state.entries.findIndex(
                      (e) => e.id === entry.id,
                    )
                    return turn === -1 ? state : { ...state, turn }
                  }),
              },
            ]
          : []),
        ...(index > 0
          ? [
              {
                id: 'move-up',
                label: 'Move up',
                icon: 'chevron-up',
                dividerBefore: true,
                run: () => apply((state) => moveEntry(state, entry.id, -1)),
              },
            ]
          : []),
        ...(index < latest.current.entries.length - 1
          ? [
              {
                id: 'move-down',
                label: 'Move down',
                icon: 'chevron-down',
                dividerBefore: index === 0,
                run: () => apply((state) => moveEntry(state, entry.id, 1)),
              },
            ]
          : []),
        {
          id: 'remove',
          label: `Remove ${entry.name}`,
          icon: 'trash',
          dividerBefore: true,
          run: () => apply((state) => removeEntry(state, entry.id)),
        },
      ],
    })
  }

  // A card dropped on the panel joins the fight as an NPC.
  const dragOver = (event) => {
    if (!isReferenceDrag(event)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    setDropOver(true)
  }
  const dragLeave = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setDropOver(false)
  }
  const drop = async (event) => {
    if (!isReferenceDrag(event)) return
    event.preventDefault()
    setDropOver(false)
    const item = readReferenceDrag(event)
    endReferenceDrag()
    if (item?.kind !== 'card') return
    try {
      const card = await fetchCard(item.path)
      await apply((state) => ({
        ...state,
        entries: [...state.entries, entryFromCard(state, card)],
      }))
    } catch (err) {
      setError(err.message)
    }
  }

  const { entries } = combat
  return html`<div
    class=${panelClass(theme)}
    data-initiative-panel
    data-drop-over=${dropOver ? '' : undefined}
    ondragover=${dragOver}
    ondragleave=${dragLeave}
    ondrop=${drop}
  >
    <${PanelActions} label="Combat actions">
      ${button('Add row', 'plus', () =>
        apply((state) => ({
          ...state,
          entries: [
            ...state.entries,
            newEntry({ name: uniqueEntryName(state, 'Creature') }),
          ],
        })),
      )}
      ${button('Add party', 'group', addParty, { 'data-add-party': true })}
      ${button('Roll for NPCs', 'dice-5', rollNpcs, {
        disabled: !entries.some(
          (entry) => entry.kind === 'npc' && entry.initiative === null,
        ),
        'data-roll': true,
      })}
      ${button('Sort', 'swap-vertical', () => apply(sortEntries), {
        disabled: entries.length < 2,
      })}
      ${
        combat.active
          ? html`
              ${button('Previous', 'skip-previous', () => apply(previousTurn), {
                'data-previous': true,
              })}
              ${button('Next turn', 'skip-next', () => apply(nextTurn), {
                color: 'primary',
                'data-next': true,
              })}
              ${button('End combat', 'stop', () => setEnding(true))}
            `
          : button('Start', 'play', () => apply(startCombat), {
              color: 'primary',
              disabled: entries.length === 0,
              'data-start': true,
            })
      }
      ${combat.active && html`<${Caption} data-round>Round ${combat.round}<//>`}
    <//>
    <${ErrorPanel} error=${error} />
    ${
      entries.length === 0
        ? html`<${Caption}
            >Nobody is in the fight yet. Add a row, add the party, or drop a
            card here.<//
          >`
        : html`<div class="table" role="table" aria-label="Initiative">
            <div class="header" role="row">
              <span role="columnheader"></span>
              <span role="columnheader">Init</span>
              <span role="columnheader">Name</span>
              <span role="columnheader">HP</span>
              <span role="columnheader">Damage / heal</span>
              <span role="columnheader">AC</span>
              <span role="columnheader">Per</span>
              <span role="columnheader"></span>
            </div>
            ${entries.map((entry, index) => entryRow(entry, index))}
          </div>`
    }
    <${ConditionPicker}
      isOpen=${picking !== null}
      who=${entries.find((entry) => entry.id === picking)?.name ?? ''}
      onClose=${() => setPicking(null)}
      onPick=${(id, value) => {
        const who = picking
        setPicking(null)
        changeConditions(who, (e) => setCondition(e, id, value))
      }}
    />
    <${Modal}
      isOpen=${ending}
      onClose=${() => setEnding(false)}
      title="End combat?"
      size="small"
      footer=${html`<${HorizontalLayout} gap="small" justifyContent="flex-end">
        <${Button}
          type="button"
          size="small"
          color="secondary"
          onClick=${() => setEnding(false)}
          >Keep fighting<//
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
          >End combat<//
        >
      <//>`}
    >
      <p>
        Everyone but the party leaves the list, and the party's initiative is
        cleared for the next fight.
      </p>
    <//>
  </div>`
}
