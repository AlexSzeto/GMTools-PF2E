// The rules reference: the rules column, `rules:` links and their actions,
// the Rules search panel with its menu entry, What links here, the Link to
// rules writing helper, and making a card from a library creature.
import { html } from 'htm/preact'
import { openVisualCardEditorWith } from '../cards/visual-card-editor.mjs'
import { cardFromEntry } from '../../shared/card-format.mjs'
import { registerHelper } from '../helpers/helper-registry.mjs'
import {
  editorSelection,
  holdEditor,
  insertIntoEditor,
  releaseEditor,
  settleEditor,
} from '../helpers/editor-targets.mjs'
import { registerColumnView } from '../workspace/column-views.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { registerLinkScheme } from '../workspace/link-schemes.mjs'
import { LinkCard } from '../documents/link-card.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import { setGridKind, workspace } from '../workspace/workspace-state.mjs'
import {
  registerCardGrid,
  setCardGridEmptyAction,
} from '../workspace/card-grid.mjs'
import { useEffect, useState } from 'preact/hooks'
import { ErrorPanel } from '../error-panel.mjs'
import { parseRulesHref } from '../../shared/rules-format.mjs'
import {
  CARD_COLUMN_WIDTH,
  CARD_PANEL_HEIGHT,
  RulesLink,
} from './entry-block.mjs'
import {
  RULES_KIND,
  fetchRulesEntry,
  rulesTarget,
  summaryCache,
  summaryOf,
} from './rules-api.mjs'
import {
  SEARCH_TITLE,
  RulesAndHomebrewsPanel,
} from './rules-homebrews-panel.mjs'
import {
  RulesSearch,
  homebrewLinkMarkdown,
  rulesLinkMarkdown,
} from './rules-search.mjs'
import { cardTarget } from '../cards/card-api.mjs'
import {
  RULEBOOK,
  RULEBOOK_FAVORITES,
  RULEBOOK_HEIGHT,
  RULEBOOK_KIND,
  RULEBOOK_WIDTH,
  RulebookFavoritesPanel,
  RulebookView,
  isRulebookHref,
  openRulebook,
} from './rulebook.mjs'
import {
  BACKLINKS_KIND,
  BacklinksView,
  RulesView,
  rulesTitle,
  titleFor,
} from './rules-view.mjs'
import { recentClickPoint } from '../workspace/click-point.mjs'

/** The Rules panel's target: one search panel. */
export const RULES_SEARCH_TARGET = Object.freeze({
  kind: 'rules-search',
  path: 'rules',
})

/** The title of an entry's panel: its name once known, else from its id. */
export function entryTitle(href) {
  const parsed = parseRulesHref(href)
  const known = parsed && summaryCache.value.get(parsed.id)
  if (!known) return rulesTitle(href)
  return titleFor(known.name, parsed)
}

/**
 * Opens a rules entry: a Rule-kind entry in the Rulebook (starting a new
 * trail), any other floating, or focuses it where it already is (floating,
 * in the Card Grid or docked).
 */
export function openRulesEntry(state, href) {
  if (isRulebookHref(href)) return openRulebook(state, href)
  const shown = openHref(state, href)
  return state.openFloating(rulesTarget(shown), {
    title: entryTitle(shown),
    at: recentClickPoint(),
  })
}

/**
 * The href an entry is already open under. A spell opened without a rank
 * points itself at its own (`spell/fireball?rank=3`), so a later link
 * without a query finds that panel rather than opening a second one. A link
 * that names a rank or an adjustment is taken as it is.
 */
export function openHref(state, href) {
  if (href.includes('?')) return href
  const prefix = `rules:${href}?`
  const open = [
    ...state.columns.value,
    ...state.floating.value,
    ...(state.gridCards?.value ?? []),
  ].find((panel) => panel.id.startsWith(prefix))
  return open ? open.id.slice('rules:'.length) : href
}

/** Puts a rules entry in the Card Grid's last slot, or focuses it there. */
export function openRulesEntryInGrid(state, href) {
  const shown = openHref(state, href)
  return state.openInGrid(rulesTarget(shown), { title: entryTitle(shown) })
}

/** Opens the Rules and Homebrews panel floating, or focuses it. */
export function openRulesSearch(state) {
  return state.openFloating(RULES_SEARCH_TARGET, { title: SEARCH_TITLE })
}

/** Floats What links here for an entry. */
export function openBacklinks(state, href) {
  const id = parseRulesHref(href)?.id ?? href
  return state.openFloating(
    { kind: BACKLINKS_KIND, path: id },
    { title: `Links to ${entryTitle(id)}` },
  )
}

/**
 * The Link to rules helper's panel: search, and a click inserts the link.
 * `query` starts the search: the text selected in the editor.
 */
export function RulesLinkHelperPanel({ target, close, search, query = '' }) {
  const [error, setError] = useState(null)
  useEffect(() => {
    if (!target) return
    holdEditor(target, 'rules-link-helper')
    return () => {
      releaseEditor(target, 'rules-link-helper')
      setTimeout(() => settleEditor(target), 0)
    }
  }, [target])

  const insert = (markdown) => {
    releaseEditor(target, 'rules-link-helper')
    if (!insertIntoEditor(target, markdown)) {
      setError('The editor this helper came from is closed.')
      return
    }
    close()
  }

  return html`<${ErrorPanel} error=${error} />
    <${RulesSearch}
      idPrefix="rules-link-helper"
      label="Find a rules entry or homebrew"
      search=${search}
      initialQuery=${query}
      onChoose=${(summary) => insert(rulesLinkMarkdown(summary))}
      onChooseHomebrew=${(card) => insert(homebrewLinkMarkdown(card.name))}
    />`
}

/**
 * Registers the rules views, `rules:` links and their actions, the Rules
 * menu entry and the Link to rules helper for a workspace.
 *
 * @param {{ state?: object, registry?: object, links?: object }} [deps]
 */
export function rulesFor({
  state = workspace,
  registry = panels,
  links = linkActions,
} = {}) {
  setGridKind(RULES_KIND)
  registerCardGrid({ state, registry, links })
  setCardGridEmptyAction(openRulesSearch)
  registerColumnView(
    RULES_KIND,
    ({ column }) =>
      html`<${RulesView} column=${column} links=${links} state=${state} />`,
    {
      title: 'Rules',
      width: CARD_COLUMN_WIDTH,
      height: CARD_PANEL_HEIGHT,
    },
  )
  registerColumnView(
    RULEBOOK_KIND,
    ({ column, registry: panelRegistry }) =>
      html`<${RulebookView}
        column=${column}
        state=${state}
        links=${links}
        registry=${panelRegistry ?? registry}
      />`,
    { title: RULEBOOK, width: RULEBOOK_WIDTH, height: RULEBOOK_HEIGHT },
  )
  registerColumnView(
    RULES_SEARCH_TARGET.kind,
    () => html`<${RulesAndHomebrewsPanel} state=${state} links=${links} />`,
    { title: SEARCH_TITLE },
  )
  registerColumnView(
    BACKLINKS_KIND,
    ({ column }) =>
      html`<${BacklinksView}
        column=${column}
        open=${(summary) => openRulesEntry(state, summary.id)}
      />`,
    { title: 'What Links Here' },
  )

  state.registerMenuEntry({
    id: 'rulebook',
    label: RULEBOOK,
    icon: 'book',
    onClick: () => openRulebook(state, ''),
  })

  state.registerMenuEntry({
    id: 'rules',
    label: SEARCH_TITLE,
    icon: 'search',
    onClick: () => openRulesSearch(state),
  })

  registerLinkScheme(
    'rules',
    (href) => (parseRulesHref(href) ? rulesTarget(href) : null),
    {
      render: ({ token, target, links: model }) =>
        html`<${RulesLink} key=${token.key} href=${target.path} links=${model}
          >${token.children ?? token.text}<//
        >`,
      // Alone in a document paragraph, the entry shows as a condensed card.
      card: (props) => html`<${LinkCard} key=${props.token.key} ...${props} />`,
    },
  )

  links.registerViewer(RULES_KIND, (target) =>
    openRulesEntry(state, target.path),
  )

  links.registerLinkAction(RULES_KIND, {
    id: 'open-column',
    label: 'Open in the Card Grid',
    icon: 'dock-bottom-1',
    when: (target) => !isRulebookHref(target.path),
    run: (target) => openRulesEntryInGrid(state, target.path),
  })

  links.registerLinkAction(RULES_KIND, {
    id: 'open-rulebook',
    label: 'Open in the Rulebook',
    icon: 'book',
    when: (target) => isRulebookHref(target.path),
    run: (target) => openRulebook(state, target.path),
  })

  links.registerLinkAction(RULES_KIND, {
    id: 'links-here',
    label: 'What Links Here',
    icon: 'link',
    // Hidden once the entry's summary says nothing links to it.
    when: (target) => {
      const id = parseRulesHref(target.path)?.id
      return !id || summaryOf(id)?.backlinks !== 0
    },
    run: (target) => openBacklinks(state, target.path),
  })

  links.registerLinkAction(RULES_KIND, {
    id: 'make-card',
    label: 'Make a Homebrew',
    icon: 'file-plus',
    when: (target) => target.path.startsWith('creature/'),
    run: async (target) => {
      const id = parseRulesHref(target.path)?.id
      if (!id) return
      const { entry } = await fetchRulesEntry(id)
      openVisualCardEditorWith(state, cardFromEntry(entry))
    },
  })

  registry.registerPanel({
    id: RULEBOOK_FAVORITES,
    title: 'Favorite Rules',
    kind: 'modal',
    icon: 'heart',
    width: '420px',
    component: RulebookFavoritesPanel,
  })

  registry.registerPanel({
    id: 'rules-link-helper',
    title: 'Link to Rules or a Homebrew',
    kind: 'modal',
    icon: 'link',
    width: '520px',
    component: RulesLinkHelperPanel,
  })

  registerHelper({
    id: 'link-rules',
    label: 'Link to Rules or a Homebrew…',
    icon: 'link',
    run: ({ editor, registry: panelRegistry = registry }) =>
      panelRegistry.openPanel('rules-link-helper', {
        target: editor,
        // Text selected in the editor starts the search.
        query: editorSelection(editor).trim(),
      }),
  })

  return { state, registry, links }
}
