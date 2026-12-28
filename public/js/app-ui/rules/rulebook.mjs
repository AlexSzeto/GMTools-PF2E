// The Rulebook: one panel that shows one Rule-kind entry at a time across its
// whole width (rules pages have tables), with a breadcrumb trail of the rule
// links followed inside it, favorites for the session, and a drop area for
// Rule results dragged from Rules and Homebrews.
import { html } from 'htm/preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { parseRulesHref } from '../../shared/rules-format.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { ResultItem, ResultList } from '../result-list.mjs'
import { droppedCardTarget, isRulebookDrag } from '../workspace/card-grid.mjs'
import { dropAreaBorder } from '../workspace/drop-area.mjs'
import { isFavorite, toggleFavorite } from '../workspace/favorites.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { PanelActions, PanelMenuButton } from '../workspace/panel-actions.mjs'
import { createStore, useStore } from '../workspace/store.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { EntryBlock } from './entry-block.mjs'
import {
  RULES_KIND,
  fetchRulesEntry,
  rulesTarget,
  summaryCache,
  summaryOf,
} from './rules-api.mjs'
import { rulesTitle } from './rules-view.mjs'

/** The Rulebook's column kind. Its path is the shown entry's rules href. */
export const RULEBOOK_KIND = 'rulebook'

/** The Rulebook's title, in the menu and on the panel. */
export const RULEBOOK = 'Rulebook'

/** The Rulebook's width in px (docked it opens at this, floating it has it). */
export const RULEBOOK_WIDTH = 640

/** The floating Rulebook's height in px. */
export const RULEBOOK_HEIGHT = 560

/** The favorites modal's panel id. */
export const RULEBOOK_FAVORITES = 'rulebook-favorites'

/** The prefix of a Rulebook favorite: `rules:rule/flanking`. */
const FAVORITE_PREFIX = 'rules:'

/** Whether a rules href is a Rule-kind entry (`rule/…`), shown in the Rulebook. */
export function isRulebookHref(href) {
  return Boolean(parseRulesHref(href)?.id?.startsWith('rule/'))
}

/**
 * The breadcrumb trail: the rules hrefs followed inside the Rulebook, the
 * last being the shown entry. In memory only; a restored Rulebook starts a
 * new trail.
 */
export const rulebookTrail = createStore([])

/** The trail after following `href`: cut back to it when already there. */
export function nextTrail(trail, href, inside) {
  if (!inside || !href) return href ? [href] : []
  const at = trail.indexOf(href)
  return at >= 0 ? trail.slice(0, at + 1) : [...trail, href]
}

/** The open Rulebook, docked or floating, or null. */
function openRulebookPanel(state) {
  const isBook = (panel) => panel.target?.kind === RULEBOOK_KIND
  return (
    state.columns.value.find(isBook) ??
    state.floating.value.find(isBook) ??
    null
  )
}

/**
 * Shows `href` in the Rulebook: in place when one is open, else in a new
 * floating one. A link followed inside the Rulebook (`inside`) adds to the
 * breadcrumb trail; any other open starts a new trail.
 *
 * @param {object} state - Workspace state
 * @param {string} href - A Rule-kind rules href, or '' for an empty Rulebook
 * @param {{ inside?: boolean }} [options]
 */
export function openRulebook(state, href, { inside = false } = {}) {
  const target = { kind: RULEBOOK_KIND, path: href ?? '' }
  const open = openRulebookPanel(state)
  if (!href && open) {
    state.raiseFloating?.(open.id)
    state.focusColumn?.(open.id)
    return open
  }
  rulebookTrail.value = nextTrail(rulebookTrail.value, href, inside)
  if (!open) return state.openFloating(target, { title: RULEBOOK })
  return (
    state.replaceColumn(open.id, target, { title: RULEBOOK }) ??
    state.replaceFloating(open.id, target, { title: RULEBOOK })
  )
}

/** An entry's name for crumbs and the favorites list. */
function nameOf(href) {
  const id = parseRulesHref(href)?.id
  return (id && summaryOf(id)?.name) || rulesTitle(href)
}

function crumbsClass(theme) {
  return css`
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: ${theme.spacing.small.gap};
    font-size: ${theme.typography.fontSize.small};
    color: ${theme.colors.text.secondary};
    & button {
      display: inline;
      border: none;
      background: none;
      padding: 0;
      cursor: pointer;
      font: inherit;
      color: ${theme.colors.primary.background};
    }
    & button:hover {
      color: ${theme.colors.primary.hover};
      text-decoration: underline;
    }
    & [aria-current] {
      color: ${theme.colors.text.primary};
    }
  `
}

/**
 * The breadcrumb trail: every entry but the last is a link back to it.
 * Nothing shows for a trail of one.
 *
 * @param {{ trail: string[], onPick: (href: string) => void }} props
 */
export function Breadcrumbs({ trail, onPick }) {
  useStore(summaryCache)
  if (trail.length < 2) return null
  const theme = currentTheme.value
  return html`<nav
    class=${crumbsClass(theme)}
    aria-label="Rulebook trail"
    data-rulebook-trail
  >
    ${trail.map((href, index) => {
      const last = index === trail.length - 1
      return html`${index > 0 && html`<span aria-hidden="true">›</span>`}
      ${
        last
          ? html`<span aria-current="page" data-crumb=${href}
              >${nameOf(href)}</span
            >`
          : html`<button
              type="button"
              data-crumb=${href}
              onClick=${() => onPick(href)}
            >
              ${nameOf(href)}
            </button>`
      }`
    })}
  </nav>`
}

function viewClass(theme, dropping) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 100%;
    min-height: 100%;
    box-sizing: border-box;
    border-radius: ${theme.border.radius.medium};
    border: ${dropAreaBorder(theme, dropping)};
    padding: ${theme.spacing.small.padding};
    & [data-stat-block] {
      width: 100%;
      max-width: none;
    }
  `
}

/**
 * A link model for the Rulebook's entry: Rule-kind links stay in the
 * Rulebook and add to its trail; the rest go to the app's links.
 */
export function rulebookLinks(state, links) {
  return {
    ...links,
    viewTarget(target, options) {
      if (target.kind === RULES_KIND && isRulebookHref(target.path)) {
        return openRulebook(state, target.path, { inside: true })
      }
      return links.viewTarget(target, options)
    },
  }
}

/** Link actions the Rulebook leaves out of its menu: it shows the entry. */
const OPEN_HERE = new Set(['open-column', 'open-rulebook'])

/**
 * The Rulebook panel.
 *
 * @param {{ column: { id: string, target: { path: string } }, state?: object,
 *   links?: object, registry?: object, load?: typeof fetchRulesEntry }} props
 */
export function RulebookView({
  column,
  state = workspace,
  links = linkActions,
  registry,
  load = fetchRulesEntry,
}) {
  const theme = currentTheme.value
  const href = column.target.path
  const parsed = href ? parseRulesHref(href) : null
  const trail = useStore(rulebookTrail)
  const [entry, setEntry] = useState(null)
  const [error, setError] = useState(null)
  const [dropping, setDropping] = useState(false)
  const inner = useMemo(() => rulebookLinks(state, links), [state, links])

  // A restored Rulebook, or one changed from outside, starts its own trail.
  useEffect(() => {
    if (href && trail[trail.length - 1] !== href) rulebookTrail.value = [href]
  }, [href])

  useEffect(() => {
    setEntry(null)
    if (!href) {
      setError(null)
      return
    }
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
      })
      .catch((err) => {
        if (!live) return
        setError(err.message)
      })
    return () => {
      live = false
    }
  }, [href])

  useStore(summaryCache)
  if (parsed) summaryOf(parsed.id)
  const target = href ? rulesTarget(href) : null
  const menuItems = () => [
    ...(registry
      ? [
          {
            id: 'rulebook-favorites',
            label: 'Favorites',
            icon: 'heart',
            run: () => registry.openPanel(RULEBOOK_FAVORITES, { state }),
          },
        ]
      : []),
    ...(target
      ? links
          .getLinkActions(target)
          .filter((action) => !OPEN_HERE.has(action.id))
      : []),
  ]

  const drop = {
    ondragover: (event) => {
      if (!isRulebookDrag(event)) return
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
      if (!dropping) setDropping(true)
    },
    ondragleave: (event) => {
      if (event.currentTarget.contains?.(event.relatedTarget)) return
      setDropping(false)
    },
    ondrop: (event) => {
      setDropping(false)
      if (!isRulebookDrag(event)) return
      event.preventDefault()
      event.stopPropagation()
      const dropped = droppedCardTarget(event)
      if (dropped?.path && isRulebookHref(dropped.path)) {
        openRulebook(state, dropped.path)
      }
    },
  }

  return html`<div
    class=${viewClass(theme, dropping)}
    data-rulebook=${href}
    data-drop-over=${dropping ? '' : undefined}
    ...${drop}
  >
    <${PanelActions} label="Rulebook actions">
      ${
        entry &&
        html`<${FavoriteHeart}
          state=${state}
          id=${entry.id}
          name=${entry.name}
        />`
      }
      <${PanelMenuButton}
        label="Rulebook actions"
        items=${menuItems}
        data-actions-menu
      />
    <//>
    <${Breadcrumbs}
      trail=${href ? trail : []}
      onPick=${(back) => openRulebook(state, back, { inside: true })}
    />
    <${ErrorPanel} error=${error} />
    ${
      !href &&
      html`<${Caption}
        >Click a rule in a document or in Rules and Homebrews, or drag a rule
        here, to read it in the Rulebook.<//
      >`
    }
    ${href && !entry && !error && html`<${Caption}>Loading ${rulesTitle(href)}…<//>`}
    ${
      entry &&
      html`<${EntryBlock}
        entry=${entry}
        value=${parsed?.value ?? undefined}
        links=${inner}
      />`
    }
  </div>`
}

/** The heart of a Rulebook entry, as documents have. */
function FavoriteHeart({ state, id, name }) {
  useStore(state.favorites)
  const key = `${FAVORITE_PREFIX}${id}`
  const favorite = isFavorite(state, key)
  return html`<${Button}
    type="button"
    size="small"
    icon="heart"
    color=${favorite ? 'primary' : 'secondary'}
    aria-pressed=${favorite}
    aria-label=${`Favorite ${name}`}
    tooltip=${favorite ? 'Remove from favorites' : 'Add to favorites'}
    data-rulebook-favorite
    onClick=${() => toggleFavorite(state, key, name)}
  />`
}

/** The session's Rulebook favorites, as rules ids. */
export function rulebookFavorites(favorites) {
  return favorites
    .filter((key) => key.startsWith(FAVORITE_PREFIX))
    .map((key) => key.slice(FAVORITE_PREFIX.length))
}

/**
 * The Favorites modal: the session's favorite rules. A click opens one in
 * the Rulebook; its heart removes it.
 *
 * @param {{ state?: object, close: () => void }} props
 */
export function RulebookFavoritesPanel({ state = workspace, close }) {
  const favorites = useStore(state.favorites)
  useStore(summaryCache)
  const ids = rulebookFavorites(favorites)
  if (ids.length === 0) {
    return html`<${Caption} data-rulebook-favorites
      >No favorite rules yet. Use the heart at the top of the Rulebook.<//
    >`
  }
  return html`<div data-rulebook-favorites>
    <${ResultList} label="Favorite rules" rows=${8}>
      ${ids.map(
        (id) =>
          html`<${HorizontalLayout}
            key=${id}
            gap="small"
            alignItems="center"
            data-rulebook-favorite-row=${id}
          >
            <div style=${{ flex: 1, minWidth: 0 }}>
              <${ResultItem}
                tooltip=${id}
                onClick=${() => {
                  openRulebook(state, id)
                  close?.()
                }}
              >
                ${nameOf(id)}
              <//>
            </div>
            <${Button}
              type="button"
              size="tiny"
              icon="heart"
              color="primary"
              aria-label=${`Remove ${nameOf(id)} from favorites`}
              tooltip="Remove from favorites"
              data-unfavorite=${id}
              onClick=${() =>
                toggleFavorite(state, `${FAVORITE_PREFIX}${id}`, nameOf(id))}
            />
          <//>`,
      )}
    <//>
  </div>`
}
