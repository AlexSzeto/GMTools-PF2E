// Conditions in the Initiative panel: each combatant's conditions (from the
// rules library or typed in), with their number, as labels that show their
// rules on a click and open their own menu on a right-click, and a picker over the library's conditions that also
// takes a condition typed in.
import { html } from 'htm/preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { conditionKey } from '../../shared/combat-format.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { ResultItem, ResultList } from '../result-list.mjs'
import { fetchRulesEntry, searchRules } from '../rules/rules-api.mjs'
import { rulesTitle } from '../rules/rules-view.mjs'
import { createStore, useStore } from '../workspace/store.mjs'

/** Condition entries loaded so far: id → entry, or null when missing. */
export const conditionEntries = createStore(new Map())

const loading = new Set()

/** Loads condition entries the cache does not have yet. */
export function loadConditions(ids, load = fetchRulesEntry) {
  for (const id of ids) {
    if (conditionEntries.value.has(id) || loading.has(id)) continue
    loading.add(id)
    load(id)
      .then(({ entry }) => entry)
      .catch(() => null)
      .then((entry) => {
        loading.delete(id)
        const next = new Map(conditionEntries.value)
        next.set(id, entry)
        conditionEntries.value = next
      })
  }
}

/** Forgets loaded conditions (tests). */
export function clearConditions() {
  loading.clear()
  conditionEntries.value = new Map()
}

/** A condition's name alone: the library's name, or the text typed in. */
export function conditionLabel(condition, entry) {
  if (!condition.id) return condition.text
  return entry?.name ?? rulesTitle(condition.id)
}

/** A condition's name and number: `Frightened 2`, `Marked 0`. */
export function conditionName(condition, entry) {
  const name = conditionLabel(condition, entry)
  return Number.isInteger(condition.value) ? `${name} ${condition.value}` : name
}

function pickerClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
  `
}

function lineClass(theme) {
  return css`
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 ${theme.spacing.small.gap};
    & button {
      padding: 0;
      border: none;
      background: none;
      font: inherit;
      color: ${theme.colors.text.primary};
      text-decoration: underline;
      text-decoration-style: dotted;
      text-decoration-color: ${theme.colors.text.secondary};
      text-underline-offset: 2px;
      cursor: pointer;
    }
    & button:hover,
    & button:focus-visible {
      text-decoration-style: solid;
      text-decoration-color: currentColor;
      outline: none;
    }
    & [data-free-text] button {
      font-style: italic;
    }
  `
}

/**
 * One combatant's conditions, each its name and number as a label. A click
 * shows a library condition's rules (a condition typed in has none, so its
 * click opens its menu); a right-click opens the condition's menu.
 *
 * @param {{ entry: object, onShow: (condition: object) => void,
 *   onMenu: (condition: object, x: number, y: number) => void }} props
 */
export function ConditionsLine({ entry, onShow, onMenu }) {
  const theme = currentTheme.value
  const loaded = useStore(conditionEntries)
  const conditions = entry.conditions ?? []
  const ids = conditions.filter((c) => c.id).map((c) => c.id)
  useEffect(() => {
    loadConditions(ids)
  }, [ids.join(',')])
  if (conditions.length === 0) return null

  return html`<span class=${lineClass(theme)} data-conditions>
    ${conditions.map((condition) => {
      const name = conditionName(condition, loaded.get(condition.id))
      return html`<span
        key=${conditionKey(condition)}
        data-condition=${condition.id || condition.text}
        data-free-text=${!condition.id || undefined}
      >
        <button
          type="button"
          aria-haspopup=${condition.id ? undefined : 'menu'}
          title=${
            condition.id
              ? `Show ${name}'s rules. Right-click to change it.`
              : `Change ${name}`
          }
          onClick=${(e) => {
            if (condition.id) return onShow(condition)
            const rect = e.currentTarget.getBoundingClientRect()
            onMenu(condition, rect.left, rect.bottom + 2)
          }}
          onContextMenu=${(e) => {
            e.preventDefault()
            e.stopPropagation()
            onMenu(condition, e.clientX, e.clientY)
          }}
        >
          ${name}
        </button>
      </span>`
    })}
  </span>`
}

/** A condition's name and number as loaded so far. */
export function currentConditionName(condition) {
  return conditionName(condition, conditionEntries.value.get(condition.id))
}

/**
 * Picks a condition from the library, with a number for valued ones, or
 * takes the text typed in the search as a condition of its own, which
 * starts at 0. Enter picks the library condition named exactly as typed,
 * or else takes the text as typed.
 *
 * @param {{ isOpen: boolean, who: string,
 *   onPick: (condition: { id?: string, text?: string, value: number|null }) => void,
 *   onClose: () => void, search?: typeof searchRules }} props
 */
export function ConditionPicker({
  isOpen,
  who,
  onPick,
  onClose,
  search = searchRules,
}) {
  const [all, setAll] = useState(null)
  const [error, setError] = useState(null)
  const [filter, setFilter] = useState('')
  const [value, setValue] = useState('1')

  useEffect(() => {
    if (!isOpen || all) return
    let live = true
    search({ kind: 'condition', limit: 100 })
      .then(({ results }) => live && setAll(results))
      .catch((err) => live && setError(err.message))
    return () => {
      live = false
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) {
      setFilter('')
      setValue('1')
    }
  }, [isOpen])

  const typed = filter.trim()
  const shown = useMemo(() => {
    const words = typed.toLowerCase()
    return (all ?? []).filter((item) => item.name.toLowerCase().includes(words))
  }, [all, typed])
  const exact = shown.find(
    (item) => item.name.toLowerCase() === typed.toLowerCase(),
  )

  const pick = (item) => {
    const number = Number(value)
    onPick({
      id: item.id,
      value:
        item.valued && Number.isInteger(number) && number >= 0 ? number : null,
    })
  }

  const pickText = (text) => onPick({ text, value: 0 })

  return html`<${Modal}
    isOpen=${isOpen}
    onClose=${onClose}
    title=${`Add a condition to ${who}`}
    size="small"
  >
    <div class=${pickerClass(currentTheme.value)} data-condition-picker>
      <${Input}
        label="Find a condition, or type your own"
        id="condition-picker-filter"
        widthScale="full"
        size="small"
        prefix="search"
        placeholder="Frightened, or Marked by the ranger"
        value=${filter}
        autoFocus
        onInput=${(e) => setFilter(e.target.value)}
        onKeyDown=${(e) => {
          if (e.key !== 'Enter') return
          e.preventDefault()
          const text = e.target.value.trim()
          if (!text) return
          const match = (all ?? []).find(
            (item) => item.name.toLowerCase() === text.toLowerCase(),
          )
          if (match) pick(match)
          else pickText(text)
        }}
      />
      <${Input}
        label="Number, for conditions that have one"
        id="condition-picker-value"
        widthScale="compact"
        size="small"
        inputMode="numeric"
        value=${value}
        onInput=${(e) => setValue(e.target.value)}
      />
      <${ErrorPanel} error=${error} />
      ${!all && !error && html`<${Caption}>Loading conditions…<//>`}
      ${
        all &&
        shown.length === 0 &&
        !typed &&
        html`<${Caption}
          >The rules library has no conditions yet. Type one of your own.<//
        >`
      }
      ${
        (shown.length > 0 || (typed && !exact)) &&
        html`<${ResultList} label="Conditions" rows=${8}>
          ${
            typed &&
            !exact &&
            html`<${ResultItem}
              key="free-text"
              title="Track this text as a condition"
              detail="Your own, starts at 0"
              data-pick-text
              onClick=${() => pickText(typed)}
            >
              Add "${typed}"
            <//>`
          }
          ${shown.map(
            (item) =>
              html`<${ResultItem}
                key=${item.id}
                title=${item.id}
                detail=${item.valued ? 'Has a value' : undefined}
                data-pick-condition=${item.id}
                onClick=${() => pick(item)}
              >
                ${item.name}
              <//>`,
          )}
        <//>`
      }
    </div>
  <//>`
}
