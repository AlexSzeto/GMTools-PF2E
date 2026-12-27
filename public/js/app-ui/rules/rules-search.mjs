// Searching the rules library: a search box with a kind filter and a
// remaster-only switch over a list of results. The Rules panel opens the
// entry chosen; the Link to rules helper puts a link to it in the editor.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { ToggleSwitch } from '../../custom-ui/io/toggle-switch.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { ENTRY_KINDS, KIND_LABELS } from '../../shared/rules-format.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { ResultItem, ResultList } from '../result-list.mjs'
import { ActionGlyph } from './entry-block.mjs'
import { searchRules } from './rules-api.mjs'

export const SEARCH_DELAY_MS = 200

/** How many results a search lists. */
export const RESULT_LIMIT = 50

const KIND_OPTIONS = [
  { label: 'Everything', value: '' },
  ...ENTRY_KINDS.map((kind) => ({ label: KIND_LABELS[kind], value: kind })),
]

/** The markdown link to an entry: `[Fireball](rules:spell/fireball)`. */
export function rulesLinkMarkdown(summary) {
  const label = summary.name.replace(/[[\]]/g, '\\$&')
  return `[${label}](rules:${summary.id})`
}

/** The second line of a result: kind, rank or level, and traits. */
export function resultDetail(summary) {
  const parts = [KIND_LABELS[summary.kind] ?? summary.kind]
  if (Number.isFinite(summary.rank)) {
    parts[0] =
      summary.rank === 0 ? `${parts[0]} cantrip` : `${parts[0]} ${summary.rank}`
  } else if (Number.isFinite(summary.level)) {
    parts[0] = `${parts[0]} ${summary.level}`
  }
  if (summary.remaster === false) parts.push('legacy')
  if (summary.homebrew) parts.push('homebrew')
  if (summary.traits?.length) parts.push(summary.traits.join(', '))
  return parts.join(' · ')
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
 * @param {{ onChoose: (summary: object) => void, idPrefix?: string,
 *   label?: string, delay?: number, search?: typeof searchRules }} props
 */
export function RulesSearch({
  onChoose,
  idPrefix = 'rules-search',
  label = 'Search the rules',
  delay = SEARCH_DELAY_MS,
  search = searchRules,
}) {
  const theme = currentTheme.value
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('')
  const [remaster, setRemaster] = useState(true)
  const [found, setFound] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    const words = query.trim()
    if (!words) {
      setFound(null)
      return
    }
    let live = true
    const timer = setTimeout(() => {
      search({ q: words, kind, remaster, limit: RESULT_LIMIT })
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
  }, [query, kind, remaster])

  const results = found?.results ?? []
  return html`<div class=${searchClass(theme)} data-rules-search>
    <${Input}
      label=${label}
      id=${`${idPrefix}-query`}
      widthScale="full"
      size="small"
      prefix="search"
      placeholder="Name or words in it"
      value=${query}
      autoFocus
      onInput=${(e) => setQuery(e.target.value)}
    />
    <${HorizontalLayout} gap="medium" style=${{ alignItems: 'flex-end' }}>
      <${Select}
        label="Kind"
        id=${`${idPrefix}-kind`}
        size="small"
        options=${KIND_OPTIONS}
        value=${kind}
        onChange=${(e) => setKind(e.target.value)}
      />
      <${ToggleSwitch}
        id=${`${idPrefix}-remaster`}
        size="small"
        label="Remaster only"
        checked=${remaster}
        onChange=${(e) => setRemaster(e.target.checked)}
      />
    <//>
    <${ErrorPanel} error=${error} />
    ${
      found &&
      results.length === 0 &&
      html`<${Caption}>Nothing in the rules matches "${query.trim()}".<//>`
    }
    ${
      results.length > 0 &&
      html`<${ResultList} label="Rules found" rows=${8}>
        ${results.map(
          (summary) =>
            html`<${ResultItem}
              key=${summary.id}
              tooltip=${summary.id}
              detail=${resultDetail(summary)}
              data-rules-result=${summary.id}
              onClick=${() => onChoose(summary)}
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
      found &&
      found.total > results.length &&
      html`<${Caption}>
        Showing ${results.length} of ${found.total}. Add words to narrow it.
      <//>`
    }
  </div>`
}
