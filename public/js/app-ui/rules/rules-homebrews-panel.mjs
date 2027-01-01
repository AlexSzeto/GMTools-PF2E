// The Search panel: one search over the rules library and the campaign's
// homebrews. A result floats where it is chosen; the results take all the
// height the panel has left. New homebrew is in the top menu's Data group.
import { html } from 'htm/preact'
import { cardTarget } from '../cards/card-api.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { rulesTarget } from './rules-api.mjs'
import { RulesSearch } from './rules-search.mjs'

/** The panel's title, in the menu and on the panel. */
export const SEARCH_TITLE = 'Search Rules'

/**
 * @param {{ state?: object, links?: object, search?: Function }} props
 */
export function RulesAndHomebrewsPanel({
  state = workspace,
  links = linkActions,
  search,
}) {
  return html`<${RulesSearch}
    fill
    label="Search the rules and homebrews"
    links=${links}
    search=${search}
    onChoose=${(summary) =>
      links.viewTarget(rulesTarget(summary.id), { title: summary.name })}
    onChooseHomebrew=${(card) =>
      links.viewTarget(cardTarget(card.name), { title: card.name })}
  />`
}
