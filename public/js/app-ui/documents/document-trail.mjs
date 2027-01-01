// Document navigation inside a panel: a document link opens its document in
// the panel it is in, and the panel keeps a breadcrumb trail of the
// documents opened there. A document already open in another panel is
// focused there instead. **Open in New Panel**, in a document link's
// right-click menu, opens it beside, as a click used to.
import { nextTrail } from '../rules/rulebook.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { createStore } from '../workspace/store.mjs'
import { targetId } from '../workspace/workspace-state.mjs'

/** The action that opens a linked document in a panel of its own. */
export const OPEN_IN_NEW_PANEL = 'open-new-panel'

/**
 * Each panel's trail: panel id → the document paths opened in it, the last
 * being the shown one. In memory only, like the Rulebook's: a restored
 * session starts each panel with its own document alone.
 */
export const documentTrails = createStore({})

/** A document's target. */
function documentTarget(path) {
  return { kind: 'document', path }
}

/** Whether a panel with `id` is open, docked or floating. */
function isOpen(state, id) {
  return (
    state.columns.value.some((column) => column.id === id) ||
    state.floating.value.some((panel) => panel.id === id)
  )
}

/**
 * The trail a panel shows: its stored trail when that ends at the document
 * it shows, else the document alone (a restored panel, or one whose
 * document was changed from outside).
 */
export function trailFor(id, path, trails = documentTrails.value) {
  const trail = trails[id]
  return trail && trail[trail.length - 1] === path ? trail : [path]
}

/**
 * Opens document `path` in the panel `fromId`, which shows `fromPath`: a
 * document open in another panel is focused there; otherwise the panel's
 * document is replaced and its trail follows it (cut back when the document
 * is already on it).
 *
 * @param {object} state - Workspace state
 * @param {string} fromId - The panel the link or crumb is in
 * @param {string} fromPath - The document that panel shows
 * @param {string} path - The document to open
 * @param {{ title?: string }} [options]
 * @returns {object|null} The panel now showing it
 */
export function openDocumentHere(state, fromId, fromPath, path, options = {}) {
  const target = documentTarget(path)
  const id = targetId(target)
  if (id === fromId) return null
  if (isOpen(state, id)) return state.openColumn(target)
  const title = options.title ?? state.documentTitle(path)
  const trail = nextTrail(trailFor(fromId, fromPath), path, true)
  const before = documentTrails.value
  const { [fromId]: _, ...rest } = before
  // Set first, so the panel shows its trail as soon as it is drawn.
  documentTrails.value = { ...rest, [id]: trail }
  const panel =
    state.replaceColumn(fromId, target, { title }) ??
    state.replaceFloating(fromId, target, { title })
  if (!panel) documentTrails.value = before
  return panel
}

/** Forgets a closed panel's trail. */
export function forgetTrail(state, id) {
  if (isOpen(state, id) || !(id in documentTrails.value)) return
  const { [id]: _, ...rest } = documentTrails.value
  documentTrails.value = rest
}

/**
 * The link model inside a document panel: a document link opens its
 * document in this panel, and a document link's right-click adds **Open in
 * New Panel**; everything else goes to the app's links.
 *
 * @param {object} state - Workspace state
 * @param {object} links - The app's link model
 * @param {{ id: string, target: { path: string } }} column - The panel
 */
export function documentLinks(state, links = linkActions, column) {
  const fromPath = column.target.path
  return {
    ...links,
    viewTarget(target, options = {}) {
      if (target.kind !== 'document') return links.viewTarget(target, options)
      return openDocumentHere(state, column.id, fromPath, target.path, {
        title: options.title,
      })
    },
    getLinkActions(target, where) {
      const actions = links.getLinkActions(target, where)
      if (target.kind !== 'document') return actions
      return [
        {
          id: OPEN_IN_NEW_PANEL,
          label: 'Open in New Panel',
          icon: 'arrow-out-up-right-square',
          run: () =>
            links.viewTarget(target, {
              placement: 'beside',
              after: column.id,
              title: state.documentTitle(target.path),
            }),
        },
        ...actions,
      ]
    },
  }
}
