// Player display: the GM's Player display column and the image actions that
// send an image to the players' screen.
import { html } from 'htm/preact'
import { registerColumnView } from '../workspace/column-views.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { SLOT_LABELS, updateDisplay } from './display-api.mjs'
import { PlayerDisplayPanel } from './player-display-panel.mjs'
import { ImagesPanel } from '../images/images-panel.mjs'

/** The panel's title (it was Player Display), in the menu and on the panel. */
export const VISUALS_TITLE = 'Visuals'

/** The Player display column's target: one display, so one column. */
export const PLAYER_DISPLAY_TARGET = Object.freeze({
  kind: 'player-display',
  path: 'player-display',
})

/**
 * Opens the Player display panel floating over the columns, or focuses it
 * where it is.
 *
 * @param {object} state - Workspace state
 */
export function openPlayerDisplayColumn(state) {
  return state.openFloating(PLAYER_DISPLAY_TARGET, {
    title: VISUALS_TITLE,
  })
}

/** The send actions, in menu order. */
export const SEND_ACTIONS = [
  {
    slot: 'background',
    id: 'show-background',
    label: 'Show as background',
    icon: 'image-alt',
  },
  {
    slot: 'left',
    id: 'show-left',
    label: 'Show on the left',
    icon: 'chevron-left',
  },
  {
    slot: 'right',
    id: 'show-right',
    label: 'Show on the right',
    icon: 'chevron-right',
  },
]

/**
 * Puts an image in one slot of the player display and tells the GM.
 *
 * @param {object} state - Workspace state (for notifications)
 * @param {string} slot - background, left or right
 * @param {string} path - Path under `images/`
 */
export async function sendToDisplay(state, slot, path) {
  try {
    await updateDisplay({ [slot]: path })
    const name = path.split('/').pop()
    state.notify(
      slot === 'background'
        ? `The players see ${name} as the background.`
        : `The players see ${name} on the ${slot}.`,
      { level: 'success' },
    )
  } catch (error) {
    state.notify(
      `Could not show the image on the ${SLOT_LABELS[slot].toLowerCase()}: ${error.message}`,
      { level: 'error' },
    )
  }
}

/**
 * Registers the Player display column with its menu entry and the image
 * actions that send an
 * image to the player display, for a workspace.
 *
 * @param {{ state?: object, registry?: object, links?: object }} [deps]
 */
export function playerDisplayFor({
  state = workspace,
  registry = panels,
  links = linkActions,
} = {}) {
  // The Images panel as a modal that picks the image for one region.
  registry.registerPanel({
    id: 'image-picker',
    title: 'Select Image',
    kind: 'modal',
    icon: 'image',
    width: '640px',
    component: ({ slot = 'background', close }) =>
      html`<${ImagesPanel}
        state=${state}
        autoFocus
        onPick=${(image) => {
          sendToDisplay(state, slot, image.path)
          close()
        }}
      />`,
  })
  const selectImage = (slot) =>
    registry.openPanel(
      'image-picker',
      { slot, title: `Select Image: ${SLOT_LABELS[slot]}` },
      { key: slot },
    )
  registerColumnView(
    'player-display',
    () => html`<${PlayerDisplayPanel} onSelect=${selectImage} />`,
    { title: VISUALS_TITLE },
  )
  state.registerMenuEntry({
    id: 'player-display',
    label: VISUALS_TITLE,
    icon: 'image-alt',
    onClick: () => openPlayerDisplayColumn(state),
  })
  for (const action of SEND_ACTIONS) {
    links.registerLinkAction('image', {
      id: action.id,
      label: action.label,
      icon: action.icon,
      run: (target) => sendToDisplay(state, action.slot, target.path),
    })
  }
  return { state, registry, links }
}
