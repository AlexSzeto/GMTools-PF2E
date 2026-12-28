// The party: the Party panel and its top menu entry.
import { html } from 'htm/preact'
import { registerColumnView } from '../workspace/column-views.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { PartyImportTool } from './party-import.mjs'
import { PartyPanel } from './party-panel.mjs'

/** The Party panel's target: one party, so one panel. */
export const PARTY_TARGET = Object.freeze({ kind: 'party', path: 'party' })

/** Opens the Party panel floating over the columns, or focuses it. */
export function openPartyPanel(state) {
  return state.openFloating(PARTY_TARGET, { title: 'Party' })
}

/** Party panel buttons other features add: functions of the panel's tools props. */
const partyTools = [
  (props) => html`<${PartyImportTool} key="pathbuilder" ...${props} />`,
]

/** Adds buttons to the Party panel's toolbar. */
export function registerPartyTool(tool) {
  partyTools.push(tool)
}

/**
 * Registers the Party panel and its menu entry for a workspace.
 *
 * @param {{ state?: object, registry?: object, links?: object }} [deps]
 */
export function partyFor({
  state = workspace,
  registry = panels,
  links = linkActions,
} = {}) {
  registerColumnView(
    'party',
    () =>
      html`<${PartyPanel}
        links=${links}
        tools=${(props) =>
          partyTools.map((tool) => tool({ ...props, registry, state }))}
      />`,
    { title: 'Party' },
  )

  state.registerMenuEntry({
    id: 'party',
    label: 'Party',
    icon: 'user',
    onClick: () => openPartyPanel(state),
  })

  return { state, registry, links }
}
