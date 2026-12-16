// Conditions in the Initiative panel: each combatant's conditions from the
// rules library, with their value and what they change, buttons to lower or
// take one off, and a picker over the library's conditions.
import { html } from 'htm/preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { conditionHref } from '../../shared/combat-format.mjs'
import { modifierText } from '../../shared/rules-format.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { ResultItem, ResultList } from '../result-list.mjs'
import { RulesLink } from '../rules/entry-block.mjs'
import { fetchRulesEntry, searchRules } from '../rules/rules-api.mjs'
import { rulesTitle } from '../rules/rules-view.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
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

/** A condition's name and value: `Frightened 2`. */
export function conditionName(condition, entry) {
  const name = entry?.name ?? rulesTitle(condition.id)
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
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: ${theme.spacing.small.gap} ${theme.spacing.medium.gap};
    & .condition {
      display: inline-flex;
      align-items: center;
      gap: ${theme.spacing.tiny.gap};
    }
    & .condition small {
      color: ${theme.colors.text.secondary};
      font-size: ${theme.typography.fontSize.small};
    }
  `
}

/**
 * One combatant's conditions, with the Add condition button.
 *
 * @param {{ entry: object, onLower: (id: string) => void,
 *   onRemove: (id: string) => void, onAdd: () => void, links?: object }} props
 */
export function ConditionsLine({
  entry,
  onLower,
  onRemove,
  onAdd,
  links = linkActions,
}) {
  const theme = currentTheme.value
  const loaded = useStore(conditionEntries)
  const conditions = entry.conditions ?? []
  useEffect(() => {
    loadConditions(conditions.map((condition) => condition.id))
  }, [conditions.map((condition) => condition.id).join(',')])

  const small = (title, icon, onClick, rest = {}) =>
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

  return html`<div class=${lineClass(theme)} data-conditions>
    ${conditions.map((condition) => {
      const found = loaded.get(condition.id)
      const name = conditionName(condition, found)
      const note = found?.modifiers?.length
        ? modifierText(found.modifiers, { value: condition.value ?? 1 })
        : ''
      return html`<span
        class="condition"
        key=${condition.id}
        data-condition=${condition.id}
      >
        <${RulesLink} href=${conditionHref(condition)} links=${links}
          >${name}<//
        >
        ${note && html`<small data-modifiers>${`(${note})`}</small>`}
        ${
          Number.isInteger(condition.value) &&
          small(`Lower ${name}`, 'minus', () => onLower(condition.id), {
            'data-lower': condition.id,
          })
        }
        ${small(`Remove ${name}`, 'x', () => onRemove(condition.id), {
          'data-remove-condition': condition.id,
        })}
      </span>`
    })}
    ${small(`Add a condition to ${entry.name}`, 'plus', onAdd, {
      'data-add-condition': entry.id,
    })}
  </div>`
}

/**
 * Picks a condition from the library, with a value for valued ones.
 *
 * @param {{ isOpen: boolean, who: string,
 *   onPick: (id: string, value: number|null) => void, onClose: () => void,
 *   search?: typeof searchRules }} props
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

  const shown = useMemo(() => {
    const words = filter.trim().toLowerCase()
    return (all ?? []).filter((item) => item.name.toLowerCase().includes(words))
  }, [all, filter])

  const pick = (item) => {
    const number = Number(value)
    onPick(
      item.id,
      item.valued && Number.isInteger(number) && number >= 1 ? number : null,
    )
  }

  return html`<${Modal}
    isOpen=${isOpen}
    onClose=${onClose}
    title=${`Add a condition to ${who}`}
    size="small"
  >
    <div class=${pickerClass(currentTheme.value)} data-condition-picker>
      <${Input}
        label="Find a condition"
        id="condition-picker-filter"
        widthScale="full"
        size="small"
        prefix="search"
        value=${filter}
        autoFocus
        onInput=${(e) => setFilter(e.target.value)}
      />
      <${Input}
        label="Value, for conditions that have one"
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
        html`<${Caption}>No condition matches "${filter.trim()}".<//>`
      }
      ${
        shown.length > 0 &&
        html`<${ResultList} label="Conditions" rows=${8}>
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
