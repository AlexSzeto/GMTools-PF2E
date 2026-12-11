// Writing helpers: the helper menu in markdown editors and the helpers in it.
import { panels } from '../workspace/panel-registry.mjs'
import { registerShortcut } from '../workspace/shortcuts.mjs'
import { workspace } from '../workspace/workspace-state.mjs'

/**
 * Registers the writing helpers and their panels for a workspace.
 *
 * @param {{ state?: object, registry?: object }} [deps]
 */
export function helpersFor({ state = workspace, registry = panels } = {}) {
  registerShortcut({
    id: 'helpers',
    keys: 'Ctrl+Space',
    description: 'Writing helpers at the cursor, while editing',
  })
  registerShortcut({
    id: 'helpers-right-click',
    keys: 'Right-click in an editor',
    description: 'The same writing helpers',
  })
  return { state, registry }
}
