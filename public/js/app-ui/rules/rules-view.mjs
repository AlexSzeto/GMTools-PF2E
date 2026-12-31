// The rules column view: one library entry as a stat block, at the rank its
// link names (a picker changes it), with its link actions as buttons. And the
// What links here view: the entries whose text links to one entry.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import {
  KIND_LABELS,
  heightenRanks,
  parseRulesHref,
  rulesHref,
} from '../../shared/rules-format.mjs'
import {
  adjustCard,
  adjustmentLabel,
  canAdjust,
} from '../../shared/monster-adjustment.mjs'
import { adjustableName } from '../cards/card-view.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { ResultItem, ResultList } from '../result-list.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { HeaderActions, PanelMenuButton } from '../workspace/panel-actions.mjs'
import { GridCloseButton } from '../workspace/card-grid.mjs'
import { useStore } from '../workspace/store.mjs'
import { EntryBlock } from './entry-block.mjs'
import {
  fetchBacklinks,
  fetchRulesEntry,
  rulesTarget,
  summaryCache,
  summaryOf,
} from './rules-api.mjs'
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
 * A rules panel's title for an entry named `name` at the parts of its link:
 * `Fireball (rank 5)`, `Frightened 2`, `Elite Goblin Warrior`.
 */
export function titleFor(name, parsed) {
  if (Number.isFinite(parsed?.value)) return `${name} ${parsed.value}`
  if (Number.isFinite(parsed?.rank)) return `${name} (Rank ${parsed.rank})`
  const label = adjustmentLabel(parsed?.adjustment)
  return label ? `${label} ${name}` : name
}

/**
 * The title of a rules entry before it loads: its name from the id
 * (`spell/fireball` → `Fireball`), with the rank, value or adjustment its
 * link names.
 */
export function rulesTitle(href) {
  const parsed = parseRulesHref(href)
  if (!parsed) return String(href ?? '')
  const slug = parsed.id.split('/').pop()
  const name = slug
    .split('-')
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ')
  return titleFor(name, parsed)
}

/** Points a rules panel (a column or a floating panel) at `href`, in place. */
export function showRules(state, column, href, title) {
  const target = rulesTarget(href)
  if (state.replaceGridCard?.(column.id, target, { title })) return
  if (state.replaceColumn?.(column.id, target, { title })) return
  state.replaceFloating?.(column.id, target, { title })
}

/**
 * Actions the entry's own view leaves out of its buttons: it already shows
 * the entry.
 */
const SHOWN_HERE = new Set(['open-column'])

/**
 * @param {{ column: { id: string, target: { path: string } },
 *   links?: object, state?: object, load?: typeof fetchRulesEntry }} props
 */
export function RulesView({
  column,
  links = linkActions,
  state = workspace,
  load = fetchRulesEntry,
}) {
  const theme = currentTheme.value
  const href = column.target.path
  const parsed = parseRulesHref(href)
  const [entry, setEntry] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!parsed) {
      setError(`"${href}" is not a link to the rules`)
      return
    }
    let live = true
    load(parsed.id)
      .then(({ entry: found }) => {
        if (!live) return
        setEntry(found)
        setError(null)
        const ranks = heightenRanks(found)
        // A spell that heightens shows its rank in the title from the start.
        if (ranks.length > 1 && !Number.isFinite(parsed.rank)) {
          const parts = { rank: found.rank }
          showRules(
            state,
            column,
            rulesHref(parsed.id, parts),
            titleFor(found.name, parts),
          )
        }
      })
      .catch((err) => {
        if (!live) return
        setEntry(null)
        setError(err.message)
      })
    return () => {
      live = false
    }
  }, [parsed?.id])

  const target = rulesTarget(href)
  // A creature can be shown Elite or Weak; the adjustment is in the link.
  const adjustment = parsed?.adjustment ?? ''
  const adjustable = entry?.kind === 'creature' && canAdjust(entry)
  const shown = adjustable ? adjustCard(entry, adjustment) : entry
  const renderName = adjustable
    ? adjustableName(adjustment, (next) => {
        const parts = { adjustment: next }
        showRules(
          state,
          column,
          rulesHref(entry.id, parts),
          titleFor(entry.name, parts),
        )
      })
    : undefined
  // Its summary says how many entries link here, for What links here.
  useStore(summaryCache)
  if (parsed) summaryOf(parsed.id)
  const actions = links
    .getLinkActions(target)
    .filter((action) => !SHOWN_HERE.has(action.id))

  return html`<div class=${viewClass(theme)} data-rules-view=${href}>
    ${
      (actions.length > 0 || column.grid) &&
      html`<${HeaderActions} label="Rules actions">
        ${
          column.grid
            ? html`<${GridCloseButton} column=${column} state=${state} />`
            : html`<${PanelMenuButton}
                label="rules actions"
                items=${() =>
                  links
                    .getLinkActions(target)
                    .filter((action) => !SHOWN_HERE.has(action.id))}
                data-actions-menu
              />`
        }
      <//>`
    }
    <${ErrorPanel} error=${error} />
    ${!entry && !error && html`<${Caption}>Loading ${rulesTitle(href)}…<//>`}
    ${
      shown &&
      html`<${EntryBlock}
        entry=${shown}
        renderName=${renderName}
        rank=${parsed?.rank ?? undefined}
        value=${parsed?.value ?? undefined}
        onRank=${(rank) => {
          const parts = { rank }
          showRules(
            state,
            column,
            rulesHref(entry.id, parts),
            titleFor(entry.name, parts),
          )
        }}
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
