// Reference cards: the card column, `card:` links and their actions, the
// Cards panel (a reading tray) with its menu entry, Find, and cards shown in
// full in documents. Cards edit in place (editable-card.mjs).
import { html } from 'htm/preact'
import { registerColumnView } from '../workspace/column-views.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { registerLinkScheme } from '../workspace/link-schemes.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import { targetId, workspace } from '../workspace/workspace-state.mjs'
import { cardTarget } from './card-api.mjs'
import { createCard } from './card-create.mjs'
import { CardView } from './card-view.mjs'
import { EditableCard, requestCardEdit } from './editable-card.mjs'
import { CardTray } from './card-tray.mjs'
import { CARDS_TARGET, openCardsPanel, sendToTray } from './tray-actions.mjs'
import { DcPanel, DCS_TARGET } from './dc-panel.mjs'
import { FindPanel } from './reference-search.mjs'
import { referenceEmbed } from './reference-embed.mjs'
import { registerHelper } from '../helpers/helper-registry.mjs'

export { CARDS_TARGET, openCardsPanel, sendToTray }

/** Opens the DCs panel floating over the columns, or focuses it. */
export function openDcPanel(state) {
  return state.openFloating(DCS_TARGET, { title: 'DCs' })
}

/** Puts a card at the top of the Cards panel and shows the panel. */
export function showCard(state, name) {
  return sendToTray(state, { kind: 'card', path: name })
}

/** Shows a card at the top of the Cards panel, open at `section`. */
export function editCard(state, name, section = 'heading') {
  requestCardEdit(name, section)
  return showCard(state, name)
}

/** Old layouts' card editor columns, which now show the card itself. */
const CARD_EDITOR_KIND = 'card-editor'

/**
 * Registers the card views, `card:` links and their actions, and the Cards
 * menu entry for a workspace.
 *
 * @param {{ state?: object, registry?: object, links?: object }} [deps]
 */
export function cardsFor({
  state = workspace,
  registry = panels,
  links = linkActions,
} = {}) {
  registerColumnView(
    'card',
    ({ column }) => html`<${CardView} column=${column} links=${links} />`,
  )
  registerColumnView(
    CARD_EDITOR_KIND,
    ({ column }) => html`<${CardView} column=${column} links=${links} />`,
    { title: 'Card' },
  )
  registerColumnView(
    CARDS_TARGET.kind,
    () =>
      html`<${CardTray}
        state=${state}
        links=${links}
        onFind=${() => registry.openPanel('reference-search', {})}
        onNew=${() => createCard(state)}
        renderCard=${(card) =>
          html`<${EditableCard} card=${card} links=${links} takesRequests />`}
      />`,
    { title: 'Cards' },
  )

  registry.registerPanel({
    id: 'reference-search',
    title: 'Find cards and rules',
    kind: 'modal',
    icon: 'search',
    width: '560px',
    component: (props) =>
      html`<${FindPanel}
        state=${state}
        onShow=${(item) => sendToTray(state, item)}
        ...${props}
      />`,
  })

  registerHelper({
    id: 'insert-reference',
    label: 'Insert card or rules…',
    icon: 'file-detail',
    run: ({ editor, registry: panelRegistry = registry }) =>
      panelRegistry.openPanel(
        'reference-search',
        { target: editor, title: 'Insert card or rules' },
        { key: editor },
      ),
  })

  state.registerMenuEntry({
    id: 'find',
    label: 'Find',
    icon: 'search',
    onClick: () => registry.openPanel('reference-search', {}),
  })

  state.registerMenuEntry({
    id: 'cards',
    label: 'Cards',
    icon: 'file-detail',
    onClick: () => openCardsPanel(state),
  })

  registerColumnView('dcs', () => html`<${DcPanel} />`, { title: 'DCs' })

  state.registerMenuEntry({
    id: 'dcs',
    label: 'DCs',
    icon: 'dice-5',
    onClick: () => openDcPanel(state),
  })

  registerLinkScheme('card', (name) => cardTarget(name), {
    embed: referenceEmbed('card', {
      renderCard: (card) =>
        html`<${EditableCard} card=${card} links=${links} />`,
    }),
  })

  links.registerViewer('card', (target) => showCard(state, target.path))

  links.registerLinkAction('card', {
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
        title: target.path,
      })
    },
  })

  links.registerLinkAction('card', {
    id: 'edit',
    label: 'Edit card',
    icon: 'edit',
    run: (target) => editCard(state, target.path),
  })

  return { state, registry, links }
}
