// Combat: the Initiative panel and its top menu entry.
import { html } from 'htm/preact'
import { registerColumnView } from '../workspace/column-views.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { entryFromCard, insertEntry } from '../../shared/combat-format.mjs'
import { fetchCard, parseCardPath } from '../cards/card-api.mjs'
import { adjustCard } from '../../shared/monster-adjustment.mjs'
import { cardFromEntry } from '../../shared/card-format.mjs'
import { parseRulesHref } from '../../shared/rules-format.mjs'
import { fetchRulesEntry, RULES_KIND } from '../rules/rules-api.mjs'
import {
  addRequest,
  changeCombat,
  combatProblem,
  fetchCombat,
} from './combat-api.mjs'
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
 * Adds a reference card to the encounter as an NPC (a second copy gets a
 * number) and opens the Initiative panel. Before the encounter starts it
 * joins at the end; once it has started, the panel asks for its initiative
 * and places it in order. A problem shows in the panel. An Elite or Weak
 * card (`?adjustment=` on its path) joins adjusted: "Elite Gannandorf", with
 * the adjusted HP.
 *
 * @param {object} state - The workspace
 * @param {string} path - The card's target path: its name, with any
 *   `?adjustment=`
 */
export async function addCardToCombat(state, path) {
  await join(state, async () => {
    const { name, adjustment } = parseCardPath(path)
    return { card: adjustCard(await fetchCard(name), adjustment) }
  })
}

/**
 * Adds a library creature to the encounter, as `addCardToCombat` adds a
 * card: the entry is made from the creature (`cardFromEntry`) and keeps its
 * library id as `rules`. `?adjustment=` on the link makes it Elite or Weak.
 *
 * @param {object} state - The workspace
 * @param {string} href - The creature's rules link path
 */
export async function addRulesCreatureToCombat(state, href) {
  await join(state, async () => {
    const parsed = parseRulesHref(href)
    if (!parsed) throw new Error(`"${href}" is not a link to the rules`)
    const { entry } = await fetchRulesEntry(parsed.id)
    return {
      card: adjustCard(cardFromEntry(entry), parsed.adjustment),
      rules: entry.id,
    }
  })
}

/**
 * Joins what `make` returns (`{ card, rules? }`): straight in before the
 * encounter, through the panel's add form once it has started.
 */
async function join(state, make) {
  try {
    const request = await make()
    const combat = await fetchCombat()
    if (combat.active) addRequest.value = request
    else
      await changeCombat((latest) =>
        insertEntry(
          latest,
          entryFromCard(latest, request.card, { rules: request.rules }),
        ),
      )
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
    label: 'Join encounter',
    icon: 'flag',
    run: (target) => addCardToCombat(state, target.path),
  })

  links.registerLinkAction(RULES_KIND, {
    id: 'add-to-combat',
    label: 'Join encounter',
    icon: 'flag',
    when: (target) => target.path.startsWith('creature/'),
    run: (target) => addRulesCreatureToCombat(state, target.path),
  })

  return { state, registry, links }
}
