// Player display: the GM's Player display panel.
import { linkActions } from '../workspace/link-actions.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { PlayerDisplayPanel } from './player-display-panel.mjs'

/**
 * Registers the Player display panel for a workspace.
 *
 * @param {{ state?: object, registry?: object, links?: object }} [deps]
 */
export function playerDisplayFor({
  state = workspace,
  registry = panels,
  links = linkActions,
} = {}) {
  registry.registerPanel({
    id: 'player-display',
    title: 'Player display',
    kind: 'floating',
    icon: 'image-alt',
    menu: true,
    component: PlayerDisplayPanel,
  })
  return { state, registry, links }
}
