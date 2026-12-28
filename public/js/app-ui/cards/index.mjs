// Reference cards (homebrews): the card column, `card:` links and their
// actions, and the card editor. The homebrews are searched in the Rules and
// Homebrews panel (rules/rules-homebrews-panel.mjs).
import { html } from 'htm/preact'
import { registerColumnView } from '../workspace/column-views.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { registerLinkScheme } from '../workspace/link-schemes.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import { setGridKind, workspace } from '../workspace/workspace-state.mjs'
import { registerCardGrid } from '../workspace/card-grid.mjs'
import { recentClickPoint } from '../workspace/click-point.mjs'
import { cardTarget, cardTitle, parseCardPath } from './card-api.mjs'
import { CARD_COLUMN_WIDTH, CARD_PANEL_HEIGHT } from '../rules/entry-block.mjs'
import { CardView } from './card-view.mjs'
import { RulesAndHomebrewsPanel } from '../rules/rules-homebrews-panel.mjs'
import {
  CARD_EDITOR_KIND,
  CARD_VISUAL_EDITOR_KIND,
  VisualCardEditor,
  openVisualCardEditor,
} from './visual-card-editor.mjs'
import { DcPanel, DCS_TARGET } from './dc-panel.mjs'
import { LinkCard } from '../documents/link-card.mjs'

/** Opens the DCs panel floating over the columns, or focuses it. */
export function openDcPanel(state) {
  return state.openFloating(DCS_TARGET, { title: 'DCs' })
}

/**
 * Opens a card floating, or focuses it where it already is (floating, in
 * the Card Grid or docked). `path` is the card's target path: its name,
 * with any `?adjustment=`.
 */
export function openCard(state, path) {
  const { name, adjustment } = parseCardPath(path)
  return state.openFloating(cardTarget(name, adjustment), {
    title: cardTitle(name, adjustment),
    at: recentClickPoint(),
  })
}

/** Puts a card in the Card Grid's last slot, or focuses it there. */
export function openCardInGrid(state, path) {
  const { name, adjustment } = parseCardPath(path)
  return state.openInGrid(cardTarget(name, adjustment), {
    title: cardTitle(name, adjustment),
  })
}

/**
 * Registers the card views, `card:` links and their actions, and the DCs
 * menu entry for a workspace.
 *
 * @param {{ state?: object, registry?: object, links?: object }} [deps]
 */
export function cardsFor({
  state = workspace,
  registry = panels,
  links = linkActions,
} = {}) {
  setGridKind('card')
  registerCardGrid({ state, registry, links })
  registerColumnView(
    'card',
    ({ column }) =>
      html`<${CardView} column=${column} links=${links} state=${state} />`,
    {
      width: CARD_COLUMN_WIDTH,
      height: CARD_PANEL_HEIGHT,
      title: (target) => {
        const { name, adjustment } = parseCardPath(target.path)
        return cardTitle(name, adjustment)
      },
    },
  )
  // The card editor. `card-editor` was the retired form editor's kind: a
  // saved layout that still has one opens this editor on the same card.
  for (const kind of [CARD_VISUAL_EDITOR_KIND, CARD_EDITOR_KIND]) {
    registerColumnView(
      kind,
      ({ column }) =>
        html`<${VisualCardEditor}
          column=${column}
          state=${state}
          links=${links}
        />`,
      { title: 'Homebrew editor' },
    )
  }
  // The retired Cards panel's kind: a saved layout that still has it open
  // shows the Rules and Homebrews panel.
  registerColumnView(
    'cards',
    () => html`<${RulesAndHomebrewsPanel} state=${state} links=${links} />`,
    { title: 'Rules and Homebrews' },
  )

  registerColumnView('dcs', () => html`<${DcPanel} />`, { title: 'DCs' })

  state.registerMenuEntry({
    id: 'dcs',
    label: 'DCs',
    icon: 'dice-5',
    onClick: () => openDcPanel(state),
  })

  // A homebrew link alone in a document paragraph shows as its condensed
  // card.
  registerLinkScheme('card', (name) => cardTarget(name), {
    card: (props) => html`<${LinkCard} key=${props.token.key} ...${props} />`,
  })

  links.registerViewer('card', (target) => openCard(state, target.path))

  links.registerLinkAction('card', {
    id: 'open-column',
    label: 'Open in the Card Grid',
    icon: 'dock-bottom-1',
    run: (target) => openCardInGrid(state, target.path),
  })

  links.registerLinkAction('card', {
    id: 'edit',
    label: 'Edit homebrew',
    icon: 'edit',
    // An Elite or Weak view edits the card itself.
    run: (target) =>
      openVisualCardEditor(state, parseCardPath(target.path).name),
  })

  return { state, registry, links }
}
