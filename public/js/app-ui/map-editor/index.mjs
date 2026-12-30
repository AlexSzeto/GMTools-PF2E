// The workspace's way into the map editor: one top menu entry that opens
// the page. Kept apart from the page itself so the workspace does not load
// Three.js and the editor's modules just to draw its menu.
import { workspace } from '../workspace/workspace-state.mjs'

/** The map editor's address. */
export const MAP_EDITOR_URL = '/map-editor'

function openMapEditor() {
  window.location.assign(MAP_EDITOR_URL)
}

/**
 * Registers the Map Editor menu entry, which opens the map editor page in
 * the same tab.
 *
 * @param {{ state?: object, go?: () => void }} [deps] - `go` replaces the
 *   page change (for tests)
 */
export function mapEditorFor({ state = workspace, go = openMapEditor } = {}) {
  state.registerMenuEntry({
    id: 'map-editor',
    label: 'Map Editor',
    icon: 'grid',
    onClick: () => go(),
  })
  return { state }
}
