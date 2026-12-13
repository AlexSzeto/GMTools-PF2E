// Link model: what viewing a target does, and the actions listed when it is right-clicked.
import { panels } from './panel-registry.mjs'
import { workspace } from './workspace-state.mjs'

/**
 * @typedef {object} LinkAction
 * @property {string} id
 * @property {string} label
 * @property {string} [icon] - ICON_MAP key
 * @property {(target: object, context: object) => void} run - Receives the
 *   target and `{ state, registry }`
 */

/**
 * @param {{ state?: object, registry?: object }} [options]
 */
export function createLinkActions({
  state = workspace,
  registry = panels,
} = {}) {
  const actions = new Map()
  const viewers = new Map()
  const context = { state, registry }

  /** Adds an action for targets of `kind`. Re-registering an id replaces it. */
  function registerLinkAction(kind, action) {
    const list = (actions.get(kind) ?? []).filter((a) => a.id !== action.id)
    actions.set(kind, [...list, action])
  }

  /** The actions for a target, each with `run()` bound to it. */
  function getLinkActions(target) {
    return (actions.get(target.kind) ?? []).map((action) => ({
      ...action,
      run: () => action.run(target, context),
    }))
  }

  /** Replaces what viewing a target of `kind` does. */
  function registerViewer(kind, viewer) {
    viewers.set(kind, viewer)
  }

  /**
   * Views a target: by default opens it in a column.
   *
   * @param {{ kind: string, path: string }} target
   * @param {{ placement?: 'document'|'beside', title?: string }} [options]
   */
  function viewTarget(target, { placement = 'beside', title } = {}) {
    const viewer = viewers.get(target.kind)
    if (viewer) return viewer(target, { placement, title }, context)
    return state.openColumn(target, {
      placement,
      title: title ?? state.documentTitle(target.path),
    })
  }

  return {
    state,
    registry,
    registerLinkAction,
    getLinkActions,
    registerViewer,
    viewTarget,
  }
}

/** The app's link model. */
export const linkActions = createLinkActions()
