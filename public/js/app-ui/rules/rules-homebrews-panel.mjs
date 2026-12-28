// The Rules and Homebrews panel: one search over the rules library and the
// campaign's homebrews, with New homebrew. A result floats where it is
// chosen; the results take all the height the panel has left.
import { html } from 'htm/preact'
import { Button } from '../../custom-ui/io/button.mjs'
import { cardTarget } from '../cards/card-api.mjs'
import { openVisualCardEditor } from '../cards/visual-card-editor.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { PanelActions } from '../workspace/panel-actions.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { rulesTarget } from './rules-api.mjs'
import { RulesSearch } from './rules-search.mjs'

/** The panel's title, in the menu and on the panel. */
export const RULES_AND_HOMEBREWS = 'Rules and Homebrews'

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
    actions=${html`<${PanelActions} label="Rules and homebrews actions">
      <${Button}
        type="button"
        size="small"
        color="secondary"
        icon="plus"
        data-new-homebrew
        onClick=${() => openVisualCardEditor(state)}
        >New homebrew<//
      >
    <//>`}
  />`
}
