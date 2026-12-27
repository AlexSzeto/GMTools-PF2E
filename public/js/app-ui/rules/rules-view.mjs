// The rules column view: one library entry as a stat block, at the rank its
// link names (a picker changes it), with its link actions as buttons. And the
// What links here view: the entries whose text links to one entry.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { KIND_LABELS, parseRulesHref } from '../../shared/rules-format.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { ResultItem, ResultList } from '../result-list.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { PanelActions } from '../workspace/panel-actions.mjs'
import { EntryBlock } from './entry-block.mjs'
import { fetchBacklinks, fetchRulesEntry, rulesTarget } from './rules-api.mjs'
import { resultDetail } from './rules-search.mjs'

/** The column kind of What links here. Its path is an entry id. */
export const BACKLINKS_KIND = 'rules-links'

function viewClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 100%;
  `
}

/**
 * The title of a rules entry before it loads: its name from the id
 * (`spell/fireball` → `Fireball`), with the rank when the link names one.
 */
export function rulesTitle(href) {
  const parsed = parseRulesHref(href)
  if (!parsed) return String(href ?? '')
  const slug = parsed.id.split('/').pop()
  const name = slug
    .split('-')
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ')
  if (Number.isFinite(parsed.value)) return `${name} ${parsed.value}`
  return Number.isFinite(parsed.rank) ? `${name} (rank ${parsed.rank})` : name
}

/**
 * Actions the entry's own view leaves out of its buttons: it already shows
 * the entry.
 */
const SHOWN_HERE = new Set(['open-column'])

/**
 * @param {{ column: { target: { path: string } }, links?: object,
 *   load?: typeof fetchRulesEntry }} props
 */
export function RulesView({
  column,
  links = linkActions,
  load = fetchRulesEntry,
}) {
  const theme = currentTheme.value
  const href = column.target.path
  const parsed = parseRulesHref(href)
  const [entry, setEntry] = useState(null)
  const [error, setError] = useState(null)
  const [rank, setRank] = useState(parsed?.rank ?? undefined)

  useEffect(() => {
    if (!parsed) {
      setError(`"${href}" is not a link to the rules`)
      return
    }
    let live = true
    setRank(parsed.rank ?? undefined)
    load(parsed.id)
      .then(({ entry: found }) => {
        if (!live) return
        setEntry(found)
        setError(null)
      })
      .catch((err) => {
        if (!live) return
        setEntry(null)
        setError(err.message)
      })
    return () => {
      live = false
    }
  }, [href])

  const target = rulesTarget(href)
  const actions = links
    .getLinkActions(target)
    .filter((action) => !SHOWN_HERE.has(action.id))

  return html`<div class=${viewClass(theme)} data-rules-view=${href}>
    ${
      actions.length > 0 &&
      html`<${PanelActions} label="Rules actions">
        ${actions.map(
          (action) =>
            html`<${Button}
              key=${action.id}
              type="button"
              size="small"
              color="secondary"
              icon=${action.icon}
              onClick=${() => action.run(target)}
              >${action.label}<//
            >`,
        )}
      <//>`
    }
    <${ErrorPanel} error=${error} />
    ${!entry && !error && html`<${Caption}>Loading ${rulesTitle(href)}…<//>`}
    ${
      entry &&
      html`<${EntryBlock}
        entry=${entry}
        rank=${rank}
        value=${parsed?.value ?? undefined}
        onRank=${setRank}
        links=${links}
      />`
    }
  </div>`
}

/**
 * What links here: every entry whose text links to the column's entry.
 *
 * @param {{ column: { target: { path: string } }, open: (summary: object) => void,
 *   load?: typeof fetchBacklinks }} props
 */
export function BacklinksView({ column, open, load = fetchBacklinks }) {
  const theme = currentTheme.value
  const id = column.target.path
  const [found, setFound] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let live = true
    load(id)
      .then((answer) => {
        if (!live) return
        setFound(answer.entries)
        setError(null)
      })
      .catch((err) => live && setError(err.message))
    return () => {
      live = false
    }
  }, [id])

  return html`<div class=${viewClass(theme)} data-rules-backlinks=${id}>
    <${ErrorPanel} error=${error} />
    ${!found && !error && html`<${Caption}>Looking for links…<//>`}
    ${
      found?.length === 0 &&
      html`<${Caption}>No entry links to ${rulesTitle(id)}.<//>`
    }
    ${
      found?.length > 0 &&
      html`<${Caption}>${backlinkCount(found.length, id)}<//>
        <${ResultList} label="Entries that link here" rows=${10}>
          ${found.map(
            (summary) =>
              html`<${ResultItem}
                key=${summary.id}
                tooltip=${summary.id}
                detail=${resultDetail(summary)}
                onClick=${() => open(summary)}
              >
                ${summary.name}
              <//>`,
          )}
        <//>`
    }
  </div>`
}

/** "3 entries link to Fireball." */
export function backlinkCount(count, id) {
  const verb = count === 1 ? 'entry links' : 'entries link'
  return `${count} ${verb} to ${rulesTitle(id)}.`
}

/** Plain words for an entry's kind (`Spell`), for titles. */
export function kindLabel(kind) {
  return KIND_LABELS[kind] ?? kind
}
