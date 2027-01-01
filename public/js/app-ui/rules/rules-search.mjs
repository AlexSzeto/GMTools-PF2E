// Searching the rules library and the campaign's homebrews: a search box
// with a kind filter and a remaster-only switch over one list of results,
// homebrews first. The Rules and Homebrews panel opens the result chosen;
// the Link to rules helper puts a link to it in the editor.
import { html } from 'htm/preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { MultiSelect } from '../../custom-ui/io/multi-select.mjs'
import { Checkbox } from '../../custom-ui/io/checkbox.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import {
  ENTRY_KINDS,
  KIND_LABELS,
  creatureType,
} from '../../shared/rules-format.mjs'
import {
  cardChanges,
  cardTarget,
  fetchCards,
  filterCards,
} from '../cards/card-api.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { ResultItem, ResultList } from '../result-list.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import {
  endCardTargetDrag,
  startCardTargetDrag,
} from '../workspace/card-grid.mjs'
import { useStore } from '../workspace/store.mjs'
import { ActionGlyph } from './entry-block.mjs'
import { rulesTarget, searchRules } from './rules-api.mjs'
import { SearchInput } from '../search-input.mjs'

export const SEARCH_DELAY_MS = 200

/** How many results a search lists. */
export const RESULT_LIMIT = 50

/** The kind that lists homebrews: the campaign's, and the library's own. */
export const HOMEBREW_KIND = 'homebrew'

/** The Kind choices; none picked means everything. */
const KIND_OPTIONS = [
  { label: 'Homebrew', value: HOMEBREW_KIND },
  ...ENTRY_KINDS.map((kind) => ({ label: KIND_LABELS[kind], value: kind })),
]

/** The markdown link to an entry: `[Fireball](rules:spell/fireball)`. */
export function rulesLinkMarkdown(summary) {
  const label = summary.name.replace(/[[\]]/g, '\\$&')
  return `[${label}](rules:${summary.id})`
}

/** The markdown link to a homebrew: `[Dagon](<card:Dagon>)`. */
export function homebrewLinkMarkdown(name) {
  const label = name.replace(/[[\]]/g, '\\$&')
  return `[${label}](<card:${name.replace(/[<>]/g, '')}>)`
}

/**
 * The second line of a result: kind, rank or level, and traits. A library
 * entry not from Foundry starts with "Homebrew", in lowercase after it.
 */
export function resultDetail(summary) {
  let kind = KIND_LABELS[summary.kind] ?? summary.kind
  if (Number.isFinite(summary.rank)) {
    kind = summary.rank === 0 ? `${kind} cantrip` : `${kind} ${summary.rank}`
  } else if (Number.isFinite(summary.level)) {
    kind = `${kind} ${summary.level}`
  }
  const parts = summary.homebrew ? ['Homebrew', kind.toLowerCase()] : [kind]
  if (summary.remaster === false) parts.push('legacy')
  if (summary.traits?.length) parts.push(summary.traits.join(', '))
  return parts.join(' · ')
}

/** A homebrew's second line: "Homebrew · creature 3 · undead". */
export function homebrewDetail(card) {
  return [
    'Homebrew',
    creatureType(card).toLowerCase(),
    (card.traits ?? []).join(', '),
  ]
    .filter(Boolean)
    .join(' · ')
}

function searchClass(theme, fill) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 100%;
    ${fill ? 'height: 100%; min-height: 0;' : ''}
    /* Only the results list grows or shrinks; the rest keep their height. */
    & > :not([data-fill]) {
      flex: 0 0 auto;
    }
  `
}

/**
 * @param {{ onChoose: (summary: object) => void,
 *   onChooseHomebrew?: (card: object) => void, idPrefix?: string,
 *   label?: string, delay?: number, search?: typeof searchRules,
 *   loadHomebrews?: typeof fetchCards, links?: object, fill?: boolean,
 *   actions?: any, initialQuery?: string }} props - with `onChooseHomebrew`, the campaign's
 *   homebrews are searched too and listed first; `fill` makes the results
 *   take all the height the panel has left; `actions` go above the search
 */
export function RulesSearch({
  onChoose,
  onChooseHomebrew,
  idPrefix = 'rules-search',
  label = 'Search the rules',
  delay = SEARCH_DELAY_MS,
  search = searchRules,
  loadHomebrews = fetchCards,
  links = linkActions,
  fill = false,
  actions = null,
  initialQuery = '',
}) {
  const theme = currentTheme.value
  // A helper started on selected text searches for it.
  const [query, setQuery] = useState(initialQuery)
  const [kinds, setKinds] = useState([])
  const [remaster, setRemaster] = useState(true)
  const [found, setFound] = useState(null)
  const [error, setError] = useState(null)
  const [homebrews, setHomebrews] = useState(null)
  const [homebrewError, setHomebrewError] = useState(null)
  const changes = useStore(cardChanges)
  const withHomebrews = Boolean(onChooseHomebrew)

  useEffect(() => {
    if (!withHomebrews) return
    let live = true
    loadHomebrews()
      .then((list) => {
        if (!live) return
        setHomebrews(list)
        setHomebrewError(null)
      })
      .catch((err) => live && setHomebrewError(err.message))
    return () => {
      live = false
    }
  }, [withHomebrews, changes])

  useEffect(() => {
    const words = query.trim()
    if (!words) {
      setFound(null)
      return
    }
    let live = true
    const timer = setTimeout(() => {
      search({ q: words, kind: kinds.join(','), remaster, limit: RESULT_LIMIT })
        .then((answer) => {
          if (!live) return
          setError(null)
          setFound(answer)
        })
        .catch((err) => {
          if (!live) return
          setFound(null)
          setError(err.message)
        })
    }, delay)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [query, kinds.join(','), remaster])

  const words = query.trim()
  // With no words, every homebrew; rules results always need words.
  const shownHomebrews = useMemo(() => {
    if (!withHomebrews || !homebrews) return []
    if (kinds.length > 0 && !kinds.includes(HOMEBREW_KIND)) return []
    return filterCards(homebrews, words)
  }, [withHomebrews, homebrews, kinds.join(','), words])
  const results = words ? (found?.results ?? []) : []
  const total = shownHomebrews.length + results.length

  const menu = (event, target) => {
    event.preventDefault()
    event.stopPropagation()
    showContextMenu({
      x: event.clientX,
      y: event.clientY,
      items: links.getLinkActions(target),
    })
  }

  const nothing = (() => {
    if (total > 0) return null
    if (words && found) {
      return withHomebrews
        ? `Nothing in the rules or the homebrews matches "${words}".`
        : `Nothing in the rules matches "${words}".`
    }
    if (!words && withHomebrews && homebrews?.length === 0) {
      return 'This campaign has no homebrews yet.'
    }
    return null
  })()

  return html`<div class=${searchClass(theme, fill)} data-rules-search>
    ${actions}
    <${SearchInput}
      label=${label}
      id=${`${idPrefix}-query`}
      widthScale="full"
      size="small"
      prefix="search"
      placeholder="name or words in it"
      value=${query}
      autoFocus
      data-panel-focus
      onInput=${(e) => setQuery(e.target.value)}
      onClear=${() => setQuery('')}
    />
    <${HorizontalLayout} gap="medium" style=${{ alignItems: 'flex-end' }}>
      <div data-kinds=${idPrefix}>
        <${MultiSelect}
          label="Kind"
          size="small"
          placeholder="everything"
          options=${KIND_OPTIONS}
          value=${kinds}
          onChange=${setKinds}
        />
      </div>
      <div data-remaster style=${{ marginBottom: '8px' }}>
        <${Checkbox}
          id=${`${idPrefix}-remaster`}
          size="small"
          label="Remaster only"
          checked=${remaster}
          onChange=${(e) => setRemaster(e.target.checked)}
        />
      </div>
    <//>
    <${ErrorPanel} error=${error ?? homebrewError} />
    ${nothing && html`<${Caption}>${nothing}<//>`}
    ${
      total > 0 &&
      html`<${ResultList}
        label=${withHomebrews ? 'Rules and homebrews found' : 'Rules found'}
        rows=${8}
        fill=${fill}
      >
        ${shownHomebrews.map(
          (card) =>
            html`<${ResultItem}
              key=${`homebrew:${card.name}`}
              tooltip=${`${card.name}\nright-click for more`}
              detail=${homebrewDetail(card)}
              data-homebrew-result=${card.name}
              draggable="true"
              ondragstart=${(event) =>
                startCardTargetDrag(event, cardTarget(card.name), {
                  title: card.name,
                  text: homebrewLinkMarkdown(card.name),
                })}
              ondragend=${endCardTargetDrag}
              onClick=${() => onChooseHomebrew(card)}
              onContextMenu=${(event) => menu(event, cardTarget(card.name))}
              >${card.name}<//
            >`,
        )}
        ${results.map(
          (summary) =>
            html`<${ResultItem}
              key=${summary.id}
              tooltip=${summary.id}
              detail=${resultDetail(summary)}
              data-rules-result=${summary.id}
              draggable="true"
              ondragstart=${(event) =>
                startCardTargetDrag(event, rulesTarget(summary.id), {
                  title: summary.name,
                  text: rulesLinkMarkdown(summary),
                  rulebook: summary.kind === 'rule',
                })}
              ondragend=${endCardTargetDrag}
              onClick=${() => onChoose(summary)}
              onContextMenu=${(event) => menu(event, rulesTarget(summary.id))}
            >
              ${summary.name}${summary.actions ? ' ' : ''}${
                summary.actions &&
                html`<${ActionGlyph} actions=${summary.actions} />`
              }
            <//>`,
        )}
      <//>`
    }
    ${
      words &&
      found &&
      found.total > results.length &&
      html`<${Caption}>
        Showing ${results.length} of ${found.total} rules entries. Add words to
        narrow it.
      <//>`
    }
  </div>`
}
