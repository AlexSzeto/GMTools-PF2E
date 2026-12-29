// Link model: what viewing a target does, and the actions listed when it is right-clicked.
import { panels } from './panel-registry.mjs'
import { workspace } from './workspace-state.mjs'

/**
 * @typedef {object} LinkAction
 * @property {string} id
 * @property {string|((target: object, context: object) => string)} label -
 *   Text, or a function of the target for labels that depend on state
 * @property {string|((target: object, context: object) => string)} [icon] -
 *   ICON_MAP key, or a function of the target
 * @property {(target: object, context: object) => void} run - Receives the
 *   target and `{ state, registry }`
 * @property {(target: object, context: object) => boolean} [when] - Lists the
 *   action only for targets this accepts (Make a card: creatures only); the
 *   context carries `place`, where the link is drawn (`'sidebar'` for the
 *   documents sidebar), so an action can be listed in one place only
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

  /**
   * The actions for a target, with labels resolved and `run()` bound to it.
   *
   * @param {object} target
   * @param {{ place?: string }} [where] - Where the link is drawn
   */
  function getLinkActions(target, { place } = {}) {
    const resolve = (value) =>
      typeof value === 'function' ? value(target, context) : value
    const here = { ...context, place }
    return (actions.get(target.kind) ?? [])
      .filter((action) => !action.when || action.when(target, here))
      .map((action) => ({
        ...action,
        label: resolve(action.label),
        icon: resolve(action.icon),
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
   * @param {{ placement?: 'document'|'beside', title?: string, after?: string }} [options]
   *   `after` is the id of the column the link is in: a new column goes
   *   right after it, full height
   */
  function viewTarget(target, { placement = 'beside', title, after } = {}) {
    const viewer = viewers.get(target.kind)
    if (viewer) return viewer(target, { placement, title, after }, context)
    return state.openColumn(target, {
      placement,
      title: title ?? state.documentTitle(target.path),
      after,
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
