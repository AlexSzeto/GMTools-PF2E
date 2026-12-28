// A link card: in a document's view mode, a homebrew or rules link that
// stands alone in its paragraph shows as a condensed card. A creature (every
// homebrew, and a library creature) has the condensed stat block's numbers;
// every card shows the first six lines of its description. Link previews
// (`cards/link-preview.mjs`) draw the same card.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { useTooltipHandlers } from '../../custom-ui/overlays/tooltip.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { adjustCard } from '../../shared/monster-adjustment.mjs'
import { creatureType, parseRulesHref } from '../../shared/rules-format.mjs'
import {
  cardChanges,
  cardTitle,
  fetchCard,
  parseCardPath,
} from '../cards/card-api.mjs'
import {
  CondensedCard,
  condensedStats,
  creatureNumbers,
  itemStats,
  FULL_RULE_EXCERPTS,
} from '../cards/condensed-card.mjs'
import { entryType } from '../rules/entry-block.mjs'
import { fetchRulesEntry, summaryOf } from '../rules/rules-api.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { useStore } from '../workspace/store.mjs'

/** The link actions a card's right-click lists, when they apply. */
export const LINK_CARD_ACTIONS = ['edit', 'add-to-combat', 'links-here']

// Rules entries do not change while the app runs: one load each.
const entries = new Map()

function loadEntry(id) {
  if (!entries.has(id)) {
    const loading = fetchRulesEntry(id).then(({ entry }) => entry)
    loading.catch(() => entries.delete(id))
    entries.set(id, loading)
  }
  return entries.get(id)
}

/**
 * The markdown link a dropped card or result becomes, or null for a target
 * that is neither a homebrew nor a rules entry: `[Dagon](<card:Dagon>)`,
 * `[Elite Dagon](<card:Dagon?adjustment=elite>)`,
 * `[Fireball](rules:spell/fireball)`.
 *
 * @param {{ kind: string, path: string }} target
 * @param {string} [title] - The name the drag carried
 */
export function linkCardMarkdown(target, title) {
  const label = (text) => String(text).replace(/[[\]]/g, '\\$&')
  if (target?.kind === 'card') {
    const { name, adjustment } = parseCardPath(target.path)
    if (!name) return null
    const path = target.path.replace(/[<>]/g, '')
    return `[${label(title || cardTitle(name, adjustment))}](<card:${path}>)`
  }
  if (target?.kind === 'rules') {
    const href = parseRulesHref(target.path)
    if (!href) return null
    const name = title || summaryOf(href.id)?.name || href.id
    return `[${label(name)}](rules:${target.path})`
  }
  return null
}

/** Forgets loaded rules entries (tests). */
export function clearLinkCardEntries() {
  entries.clear()
}

/**
 * What a link card shows for a target, loaded: `{ creature, name, type,
 * stats, body, rolls, vars }`: `stats` is a creature's numbers or an item's
 * price, category, damage and AC bonus, and empty for anything else.
 *
 * @param {{ kind: string, path: string }} target - A `card` or `rules` target
 */
export async function loadLinkShown(target) {
  if (target.kind === 'card') {
    const { name, adjustment } = parseCardPath(target.path)
    const card = await fetchCard(name)
    const shown = adjustment ? adjustCard(card, adjustment) : card
    return {
      creature: true,
      name: cardTitle(card.name, adjustment),
      type: creatureType(shown),
      stats: condensedStats(creatureNumbers(shown)),
      body: card.body ?? '',
      rolls: {},
      vars: { level: shown.level },
    }
  }
  const href = parseRulesHref(target.path)
  if (!href) throw new Error(`Not a rules entry: ${target.path}`)
  const entry = await loadEntry(href.id)
  if (entry.kind === 'creature') {
    const shown = href.adjustment ? adjustCard(entry, href.adjustment) : entry
    return {
      creature: true,
      name: cardTitle(entry.name, href.adjustment),
      type: creatureType(shown),
      stats: condensedStats(creatureNumbers(shown)),
      body: entry.body ?? '',
      rolls: entry.rolls ?? {},
      vars: { level: shown.level },
    }
  }
  return {
    creature: false,
    kind: entry.kind,
    name: entry.name,
    stats: entry.kind === 'item' ? itemStats(entry) : [],
    type: entryType(entry, {
      rank: href.rank ?? undefined,
      value: href.value ?? undefined,
    }),
    body: entry.body,
    rolls: entry.rolls ?? {},
    vars: { level: entry.level, value: href.value ?? 1 },
  }
}

function linkCardClass(theme) {
  return css`
    margin: ${theme.spacing.small.gap} 0;
    cursor: pointer;
    &:hover,
    &:focus-visible {
      border-color: ${theme.colors.border.highlight};
      outline: none;
    }
    & .loading {
      color: ${theme.colors.text.secondary};
    }
  `
}

/**
 * A loaded entry as a condensed card: its heading, a creature's numbers, and
 * the first six lines of its description.
 *
 * @param {{ shown: object, links?: object }} props - `shown` from
 *   `loadLinkShown`; other props go on the card
 */
export function CondensedLinkCard({ shown, links, ...rest }) {
  return html`<${CondensedCard}
    name=${shown.name}
    type=${shown.type}
    stats=${shown.stats ?? []}
    excerpt=${shown.body}
    rolls=${shown.rolls}
    vars=${shown.vars}
    links=${links}
    fullExcerpt=${FULL_RULE_EXCERPTS && shown.kind === 'rule'}
    data-link-creature=${shown.creature ? '' : undefined}
    ...${rest}
  />`
}

/**
 * @param {{ target: { kind: string, path: string }, token: object,
 *   links: object, fallback: any }} props - `fallback` is drawn when the
 *   target cannot be loaded (a missing homebrew or entry)
 */
export function LinkCard({ target, token, links, fallback }) {
  const theme = currentTheme.value
  const changed = useStore(cardChanges)
  const [shown, setShown] = useState(null)
  const [failed, setFailed] = useState(false)
  const label = String(token.text ?? '').trim() || target.path
  const hover = useTooltipHandlers(`Show ${label}\nRight-click for more`)

  useEffect(() => {
    let live = true
    setFailed(false)
    loadLinkShown(target)
      .then((next) => live && setShown(next))
      .catch(() => live && setFailed(true))
    return () => {
      live = false
    }
  }, [target.kind, target.path, target.kind === 'card' ? changed : 0])

  if (failed) return fallback

  const open = () => links.viewTarget(target, { title: shown?.name ?? label })
  const menu = (event) => {
    event.preventDefault()
    event.stopPropagation()
    const items = links
      .getLinkActions(target)
      .filter((action) => LINK_CARD_ACTIONS.includes(action.id))
    showContextMenu({ x: event.clientX, y: event.clientY, items })
  }

  const props = {
    class: linkCardClass(theme),
    role: 'link',
    tabIndex: 0,
    'aria-label': shown?.name ?? label,
    'data-link-card': `${target.kind}:${target.path}`,
    ...hover,
    onClick: open,
    onKeyDown: (event) => {
      if (event.key === 'Enter') open()
    },
    onContextMenu: menu,
  }

  if (!shown) {
    return html`<${CondensedCard}
      key=${token.key}
      name=${label}
      type=${html`<span class="loading">…</span>`}
      ...${props}
    />`
  }
  return html`<${CondensedLinkCard}
    key=${token.key}
    shown=${shown}
    links=${links}
    ...${props}
  />`
}
