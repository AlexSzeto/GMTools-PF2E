// Combat: the Initiative panel and its top menu entry.
import { html } from 'htm/preact'
import { registerColumnView } from '../workspace/column-views.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { entryFromCard } from '../../shared/combat-format.mjs'
import { fetchCard } from '../cards/card-api.mjs'
import { changeCombat, combatProblem } from './combat-api.mjs'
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
 * Adds a reference card to combat as an NPC (a second copy gets a number)
 * and opens the Initiative panel. A problem shows in the panel.
 *
 * @param {object} state - The workspace
 * @param {string} name - The card's name
 */
export async function addCardToCombat(state, name) {
  try {
    const card = await fetchCard(name)
    await changeCombat((combat) => ({
      ...combat,
      entries: [...combat.entries, entryFromCard(combat, card)],
    }))
    combatProblem.value = null
  } catch (err) {
    combatProblem.value = err.message
  }
  openInitiativePanel(state)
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

  links.registerLinkAction('card', {
    id: 'add-to-combat',
    label: 'Add to combat',
    icon: 'flag',
    run: (target) => addCardToCombat(state, target.path),
  })

  return { state, registry, links }
}
