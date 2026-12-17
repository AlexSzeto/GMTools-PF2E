// Find: one search over the campaign's cards and the rules library, in a
// modal like Insert image. With nothing typed it lists the favorites; a
// search lists favorites first, then cards, then rules entries. Picking one
// puts it in the Cards panel, or, from a writing helper, writes it into the
// document as a full card.
import { html } from 'htm/preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { ToggleSwitch } from '../../custom-ui/io/toggle-switch.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { ENTRY_KINDS, KIND_LABELS } from '../../shared/rules-format.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import {
  holdEditor,
  insertIntoEditor,
  releaseEditor,
  settleEditor,
} from '../helpers/editor-targets.mjs'
import { ResultItem, ResultList } from '../result-list.mjs'
import { ActionGlyph } from '../rules/entry-block.mjs'
import { searchRules } from '../rules/rules-api.mjs'
import {
  RESULT_LIMIT,
  SEARCH_DELAY_MS,
  resultDetail,
} from '../rules/rules-search.mjs'
import { rulesTitle } from '../rules/rules-view.mjs'
import { useStore } from '../workspace/store.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { cardDetail, fetchCards, filterCards } from './card-api.mjs'
import { referenceMarkdown } from './reference-drag.mjs'

/** The kind choices: everything, cards, then each kind of rules entry. */
export const FIND_KINDS = [
  { label: 'Everything', value: '' },
  { label: 'Cards', value: 'card' },
  ...ENTRY_KINDS.map((kind) => ({ label: KIND_LABELS[kind], value: kind })),
]

/** The favorites that are cards or rules entries, as tray items. */
export function referenceFavorites(favorites) {
  return favorites
    .map((key) => {
      const match = String(key).match(/^(card|rules):(.+)$/)
      return match ? { kind: match[1], path: match[2] } : null
    })
    .filter(Boolean)
}

/** A result row: `{ kind, path, name, detail, actions? }`. */
function cardRow(card) {
  return {
    kind: 'card',
    path: card.name,
    name: card.name,
    detail: ['Card', cardDetail(card)].filter(Boolean).join(' · '),
  }
}

function rulesRow(summary) {
  return {
    kind: 'rules',
    path: summary.id,
    name: summary.name,
    detail: resultDetail(summary),
    actions: summary.actions,
  }
}

/**
 * Puts favorites first, keeping the order within each group.
 *
 * @param {object[]} rows
 * @param {string[]} favorites - Favorite keys (`card:Dagon`)
 */
export function favoritesFirst(rows, favorites) {
  const liked = new Set(favorites)
  const key = (row) => `${row.kind}:${row.path}`
  return [
    ...rows.filter((row) => liked.has(key(row))),
    ...rows.filter((row) => !liked.has(key(row))),
  ]
}

function searchClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 100%;
  `
}

/**
 * @param {{ onPick: (item: { kind: string, path: string, name: string }) => void,
 *   state?: object, idPrefix?: string, delay?: number,
 *   search?: typeof searchRules, loadCards?: typeof fetchCards }} props
 */
export function ReferenceSearch({
  onPick,
  state = workspace,
  idPrefix = 'find',
  delay = SEARCH_DELAY_MS,
  search = searchRules,
  loadCards = fetchCards,
}) {
  const theme = currentTheme.value
  const favorites = useStore(state.favorites)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('')
  const [remaster, setRemaster] = useState(true)
  const [cards, setCards] = useState([])
  const [rules, setRules] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let live = true
    loadCards()
      .then((list) => live && setCards(list))
      .catch((err) => live && setError(err.message))
    return () => {
      live = false
    }
  }, [])

  const words = query.trim()
  const wantsRules = kind !== 'card'
  const wantsCards = kind === '' || kind === 'card'

  useEffect(() => {
    if (!words || !wantsRules) {
      setRules(null)
      return
    }
    let live = true
    const timer = setTimeout(() => {
      search({ q: words, kind, remaster, limit: RESULT_LIMIT })
        .then((answer) => {
          if (!live) return
          setError(null)
          setRules(answer)
        })
        .catch((err) => {
          if (!live) return
          setRules(null)
          setError(err.message)
        })
    }, delay)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [words, kind, remaster])

  const rows = useMemo(() => {
    if (!words) {
      const byName = new Map(cards.map((card) => [card.name, card]))
      return referenceFavorites(favorites)
        .filter((item) => (kind === 'card' ? item.kind === 'card' : true))
        .map((item) =>
          item.kind === 'card'
            ? byName.has(item.path)
              ? cardRow(byName.get(item.path))
              : { ...item, name: item.path, detail: 'Card' }
            : { ...item, name: rulesTitle(item.path), detail: 'Rules' },
        )
    }
    const found = [
      ...(wantsCards ? filterCards(cards, words).map(cardRow) : []),
      ...(rules?.results ?? []).map(rulesRow),
    ]
    return favoritesFirst(found, favorites)
  }, [words, kind, cards, rules, favorites])

  return html`<div class=${searchClass(theme)} data-reference-search>
    <${Input}
      label="Find a card or rules entry"
      id=${`${idPrefix}-query`}
      widthScale="full"
      size="small"
      prefix="search"
      placeholder="Name, type, trait or words in it"
      value=${query}
      autoFocus
      onInput=${(e) => setQuery(e.target.value)}
    />
    <${HorizontalLayout} gap="medium" style=${{ alignItems: 'flex-end' }}>
      <${Select}
        label="Kind"
        id=${`${idPrefix}-kind`}
        size="small"
        options=${FIND_KINDS}
        value=${kind}
        onChange=${(e) => setKind(e.target.value)}
      />
      ${
        wantsRules &&
        html`<${ToggleSwitch}
          id=${`${idPrefix}-remaster`}
          size="small"
          label="Remaster only"
          checked=${remaster}
          onChange=${(e) => setRemaster(e.target.checked)}
        />`
      }
    <//>
    <${ErrorPanel} error=${error} />
    ${
      !words &&
      rows.length === 0 &&
      html`<${Caption}
        >Type to search. Cards and rules you mark with the heart in the Cards
        panel show here first.<//
      >`
    }
    ${
      words &&
      rows.length === 0 &&
      (rules || !wantsRules) &&
      html`<${Caption}>Nothing matches "${words}".<//>`
    }
    ${
      rows.length > 0 &&
      html`<${ResultList} label=${words ? 'Found' : 'Favorites'} rows=${8}>
        ${rows.map(
          (row) =>
            html`<${ResultItem}
              key=${`${row.kind}:${row.path}`}
              title=${row.path}
              detail=${row.detail}
              data-find-result=${`${row.kind}:${row.path}`}
              onClick=${() =>
                onPick({ kind: row.kind, path: row.path, name: row.name })}
            >
              ${row.name}${row.actions ? ' ' : ''}${
                row.actions && html`<${ActionGlyph} actions=${row.actions} />`
              }
            <//>`,
        )}
      <//>`
    }
    ${
      rules &&
      rules.total > rules.results.length &&
      html`<${Caption}>
        Showing ${rules.results.length} of ${rules.total} rules entries. Add
        words to narrow it.
      <//>`
    }
  </div>`
}

/**
 * The Find modal. From a writing helper (`target` is its editor) a pick
 * writes the card into the document; otherwise it goes to the Cards panel.
 *
 * @param {{ target?: string, close: () => void, state?: object,
 *   onShow: (item: object) => void, search?: typeof searchRules,
 *   loadCards?: typeof fetchCards }} props
 */
export function FindPanel({
  target,
  close,
  state = workspace,
  onShow,
  ...rest
}) {
  const [error, setError] = useState(null)
  useEffect(() => {
    if (!target) return
    holdEditor(target, 'find')
    return () => {
      releaseEditor(target, 'find')
      setTimeout(() => settleEditor(target), 0)
    }
  }, [target])

  const pick = (item) => {
    if (!target) {
      onShow(item)
      close()
      return
    }
    releaseEditor(target, 'find')
    if (!insertIntoEditor(target, referenceMarkdown(item))) {
      setError('The editor this came from is closed.')
      return
    }
    close()
  }

  return html`<${ErrorPanel} error=${error} />
    <${ReferenceSearch} state=${state} onPick=${pick} ...${rest} />`
}
