// The rules reference: the rules column, `rules:` links and their actions,
// the Rules search panel with its menu entry, What links here, the Link to
// rules writing helper, and making a card from a library creature.
import { html } from 'htm/preact'
import { openVisualCardEditorWith } from '../cards/visual-card-editor.mjs'
import { cardFromEntry } from '../../shared/card-format.mjs'
import { registerHelper } from '../helpers/helper-registry.mjs'
import {
  holdEditor,
  insertIntoEditor,
  releaseEditor,
  settleEditor,
} from '../helpers/editor-targets.mjs'
import { registerColumnView } from '../workspace/column-views.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { registerLinkScheme } from '../workspace/link-schemes.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import { targetId, workspace } from '../workspace/workspace-state.mjs'
import { useEffect, useState } from 'preact/hooks'
import { ErrorPanel } from '../error-panel.mjs'
import { parseRulesHref, rulesHref } from '../../shared/rules-format.mjs'
import {
  CARD_COLUMN_WIDTH,
  CARD_PANEL_HEIGHT,
  RulesLink,
} from './entry-block.mjs'
import {
  RULES_KIND,
  fetchRulesEntry,
  rankChoices,
  rulesTarget,
  summaryCache,
} from './rules-api.mjs'
import { PickText } from './pick-text.mjs'
import { useStore } from '../workspace/store.mjs'
import {
  RULES_AND_HOMEBREWS,
  RulesAndHomebrewsPanel,
} from './rules-homebrews-panel.mjs'
import {
  RulesSearch,
  homebrewLinkMarkdown,
  rulesLinkMarkdown,
} from './rules-search.mjs'
import { cardTarget } from '../cards/card-api.mjs'
import {
  BACKLINKS_KIND,
  BacklinksView,
  RulesView,
  rulesTitle,
  showRules,
  titleFor,
} from './rules-view.mjs'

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
 * A rules panel's title. A spell that heightens shows "Fireball (Rank 3)"
 * with "Rank 3" clickable: it picks another rank, and the panel follows.
 */
export function RulesTitle({ column, state, text: title }) {
  const choices = useStore(rankChoices)
  const parsed = parseRulesHref(column.target.path)
  const ranks = parsed ? (choices.get(parsed.id) ?? []) : []
  const rankText = `Rank ${parsed?.rank}`
  const suffix = ` (${rankText})`
  if (
    !parsed ||
    ranks.length < 2 ||
    !Number.isFinite(parsed.rank) ||
    !String(title).endsWith(suffix)
  ) {
    return title
  }
  const name = String(title).slice(0, -suffix.length)
  return html`${name} (<${PickText}
      value=${String(parsed.rank)}
      options=${ranks.map((rank) => ({
        value: String(rank),
        label: `Rank ${rank}`,
      }))}
      tooltip="Click to pick another rank"
      data-title-rank=${parsed.rank}
      onSelect=${(value) => {
        const parts = { rank: Number(value) }
        showRules(
          state,
          column,
          rulesHref(parsed.id, parts),
          titleFor(name, parts),
        )
      }}
      >${rankText}<//
    >)`
}

/** Floats a rules entry over the columns, or focuses it where it is. */
export function floatRules(state, href) {
  return state.openFloating(rulesTarget(href), { title: entryTitle(href) })
}

/** Opens the Rules and Homebrews panel floating, or focuses it. */
export function openRulesSearch(state) {
  return state.openFloating(RULES_SEARCH_TARGET, { title: RULES_AND_HOMEBREWS })
}

/** Floats What links here for an entry. */
export function openBacklinks(state, href) {
  const id = parseRulesHref(href)?.id ?? href
  return state.openFloating(
    { kind: BACKLINKS_KIND, path: id },
    { title: `Links to ${entryTitle(id)}` },
  )
}

/** The Link to rules helper's panel: search, and a click inserts the link. */
export function RulesLinkHelperPanel({ target, close, search }) {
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
  registerColumnView(
    RULES_KIND,
    ({ column }) =>
      html`<${RulesView} column=${column} links=${links} state=${state} />`,
    {
      title: 'Rules',
      width: CARD_COLUMN_WIDTH,
      height: CARD_PANEL_HEIGHT,
      titleView: RulesTitle,
    },
  )
  registerColumnView(
    RULES_SEARCH_TARGET.kind,
    () => html`<${RulesAndHomebrewsPanel} state=${state} links=${links} />`,
    { title: RULES_AND_HOMEBREWS },
  )
  registerColumnView(
    BACKLINKS_KIND,
    ({ column }) =>
      html`<${BacklinksView}
        column=${column}
        open=${(summary) => floatRules(state, summary.id)}
      />`,
    { title: 'What links here' },
  )

  state.registerMenuEntry({
    id: 'rules',
    label: RULES_AND_HOMEBREWS,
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
    },
  )

  links.registerViewer(RULES_KIND, (target) => floatRules(state, target.path))

  links.registerLinkAction(RULES_KIND, {
    id: 'open-column',
    label: 'Open in a column',
    icon: 'dock-bottom-1',
    run: (target) => {
      const id = targetId(target)
      if (state.floating?.value?.some((panel) => panel.id === id)) {
        return state.dockFloating(id)
      }
      return state.openColumn(target, {
        placement: 'beside',
        title: entryTitle(target.path),
      })
    },
  })

  links.registerLinkAction(RULES_KIND, {
    id: 'links-here',
    label: 'What links here',
    icon: 'link',
    run: (target) => openBacklinks(state, target.path),
  })

  links.registerLinkAction(RULES_KIND, {
    id: 'make-card',
    label: 'Make a homebrew',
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
    id: 'rules-link-helper',
    title: 'Link to rules or a homebrew',
    kind: 'modal',
    icon: 'link',
    width: '520px',
    component: RulesLinkHelperPanel,
  })

  registerHelper({
    id: 'link-rules',
    label: 'Link to rules or a homebrew…',
    icon: 'link',
    run: ({ editor, registry: panelRegistry = registry }) =>
      panelRegistry.openPanel('rules-link-helper', { target: editor }),
  })

  return { state, registry, links }
}
