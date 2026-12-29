// Combat: the Initiative panel and its top menu entry.
import { html } from 'htm/preact'
import { registerColumnView } from '../workspace/column-views.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { fetchCard, parseCardPath } from '../cards/card-api.mjs'
import { adjustCard } from '../../shared/monster-adjustment.mjs'
import { cardFromEntry, sameCardName } from '../../shared/card-format.mjs'
import { fetchParty, partyStore } from '../party/party-api.mjs'
import { parseRulesHref } from '../../shared/rules-format.mjs'
import { fetchRulesEntry, RULES_KIND } from '../rules/rules-api.mjs'
import { addRequest, combatProblem } from './combat-api.mjs'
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
 * Adds a reference card to the encounter as an NPC: the Initiative panel
 * opens with its add form, which asks how many (and their HP, filled from
 * the card). Copies share the card's name and get a token number in their
 * notes. A card a party member links to adds nothing: the party's row is
 * already there. A problem shows in the panel. An Elite or Weak card
 * (`?adjustment=` on its path) joins adjusted: "Elite Gannandorf", with the
 * adjusted HP.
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
 * Adds a dropped card target (`{ kind, path }`, a Card Grid card or a Rules
 * and Homebrews result): a homebrew or a library creature joins as from its
 * Join encounter; anything else says it cannot.
 *
 * @param {object} state - The workspace
 * @param {{ kind: string, path: string } | null} target
 */
export async function addDroppedToCombat(state, target) {
  if (target?.kind === 'card') return addCardToCombat(state, target.path)
  if (target?.kind === RULES_KIND && target.path.startsWith('creature/'))
    return addRulesCreatureToCombat(state, target.path)
  combatProblem.value = 'Only a creature or a homebrew joins the encounter.'
}

/** Whether a card (not a library creature) is one a party member links to. */
async function isPartyCard({ card, rules }) {
  if (rules || card.adjustment) return false
  const party = await fetchParty().catch(() => partyStore.value)
  return (party?.members ?? []).some(
    (member) => member.card && sameCardName(member.card, card.name),
  )
}

/**
 * Joins what `make` returns (`{ card, rules? }`) through the panel's add
 * form, which asks how many; a party member's card adds nothing.
 */
async function join(state, make) {
  try {
    const request = await make()
    if (!(await isPartyCard(request))) addRequest.value = request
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
    () =>
      html`<${InitiativePanel}
        links=${links}
        onDropTarget=${(target) => addDroppedToCombat(state, target)}
      />`,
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
