// Combat: the Initiative panel and its top menu entry.
import { html } from 'htm/preact'
import { registerColumnView } from '../workspace/column-views.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { InitiativePanel } from './initiative-panel.mjs'

/** The Initiative panel's target: one combat, so one panel. */
export const INITIATIVE_TARGET = Object.freeze({
  kind: 'initiative',
  path: 'initiative',
})

/** Opens the Initiative panel floating over the columns, or focuses it. */
export function openInitiativePanel(state) {
  return state.openFloating(INITIATIVE_TARGET, { title: 'Initiative' })
}

/**
 * Registers the Initiative panel and its menu entry for a workspace.
 *
 * @param {{ state?: object, registry?: object, links?: object }} [deps]
 */
export function combatFor({
  state = workspace,
  registry = panels,
  links = linkActions,
} = {}) {
  registerColumnView(
    'initiative',
    () => html`<${InitiativePanel} links=${links} />`,
    { title: 'Initiative' },
  )

  state.registerMenuEntry({
    id: 'initiative',
    label: 'Initiative',
    icon: 'flag',
    onClick: () => openInitiativePanel(state),
  })

  return { state, registry, links }
}
