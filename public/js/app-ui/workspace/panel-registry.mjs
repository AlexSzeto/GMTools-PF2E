// Panel registry: panel definitions and the open floating, full-sized and
// modal panels.
import { createStore } from './store.mjs'
import { workspace } from './workspace-state.mjs'

/**
 * @typedef {object} PanelDefinition
 * @property {string} id
 * @property {string} title
 * @property {'floating'|'full'|'modal'} kind
 * @property {Function} component - Receives the open props plus `{ close, panel }`
 * @property {boolean} [menu] - Adds a top menu button that opens the panel
 * @property {string} [icon] - ICON_MAP key for the menu button and tray chip
 * @property {string} [width] - Floating panel CSS width (default 360px), or
 *   the modal's width
 * @property {string} [position] - Floating panel initial position (default top-right)
 * @property {'small'|'medium'|'large'|'full'} [size] - Modal size when no
 *   width is given (default medium)
 */

/**
 * @param {{ state?: object }} [options] - Workspace state whose top menu gets
 *   the `menu: true` panels
 */
export function createPanelRegistry({ state = workspace } = {}) {
  const definitions = new Map()
  const open = createStore([])
  let instanceNonce = 0

  /** Adds a panel definition. Re-registering an id replaces it. */
  function registerPanel(definition) {
    definitions.set(definition.id, definition)
    if (definition.menu) {
      state.registerMenuEntry({
        id: `panel:${definition.id}`,
        label: definition.title,
        icon: definition.icon,
        onClick: () => openPanel(definition.id),
      })
    }
    return definition
  }

  function getDefinition(id) {
    return definitions.get(id)
  }

  /**
   * Opens a panel, or brings back the open one with the same id and key.
   * Only one full-sized panel is open at a time.
   *
   * @param {string} id
   * @param {object} [props] - Passed to the panel component
   * @param {{ key?: string }} [options] - Distinguishes instances of one panel
   *   (for example a Details panel per document)
   * @returns {object|null} The open panel instance
   */
  function openPanel(id, props = {}, { key = '' } = {}) {
    const definition = definitions.get(id)
    if (!definition) {
      state.notify(`There is no panel called ${id}.`, { level: 'error' })
      return null
    }
    const instanceKey = `${id}:${key}`
    const existing = open.value.find((p) => p.instanceKey === instanceKey)
    // A locked layout takes no new floating panel; modals are not part of it.
    if (!existing && definition.kind === 'floating' && refused()) return null
    if (existing) {
      const restored = { ...existing, props, minimized: false }
      open.value = [...open.value.filter((p) => p !== existing), restored]
      return restored
    }
    instanceNonce += 1
    const panel = {
      instanceId: `panel-${instanceNonce}`,
      instanceKey,
      id,
      kind: definition.kind,
      props,
      pinned: false,
      minimized: false,
    }
    const others =
      definition.kind === 'full'
        ? open.value.filter((p) => p.kind !== 'full')
        : open.value
    open.value = [...others, panel]
    return panel
  }

  function update(instanceId, change) {
    open.value = open.value.map((p) =>
      p.instanceId === instanceId ? { ...p, ...change(p) } : p,
    )
  }

  /** Renames an open panel (its title bar). */
  function setPanelTitle(instanceId, title) {
    update(instanceId, (p) => ({ props: { ...p.props, title } }))
  }

  /** Whether the open layout is locked, after saying so. */
  const refused = () => state.refuseLocked?.() === true

  const isFloating = (instanceId) =>
    open.value.some((p) => p.instanceId === instanceId && p.kind === 'floating')

  /** Closes one panel. A locked layout keeps its floating panels. */
  function closePanel(instanceId) {
    if (isFloating(instanceId) && refused()) return
    open.value = open.value.filter((p) => p.instanceId !== instanceId)
  }

  /**
   * Pins or unpins a floating panel. Unpinning also restores it. A locked
   * layout keeps its panels pinned, so an outside click cannot close them.
   */
  function togglePin(instanceId) {
    const panel = open.value.find((p) => p.instanceId === instanceId)
    if (panel?.pinned && refused()) return
    update(instanceId, (p) => ({ pinned: !p.pinned, minimized: false }))
  }

  /** Minimizes a pinned panel to the footer tray. */
  function minimizePanel(instanceId) {
    update(instanceId, (p) => (p.pinned ? { minimized: true } : {}))
  }

  /** Brings a minimized panel back. */
  function restorePanel(instanceId) {
    update(instanceId, () => ({ minimized: false }))
  }

  /** Closes every floating panel that is not pinned (an outside click). */
  function dismissUnpinned() {
    const keep = open.value.filter((p) => p.kind !== 'floating' || p.pinned)
    if (keep.length !== open.value.length) open.value = keep
  }

  /** The open full-sized panel, or null. */
  function fullPanel() {
    return open.value.find((p) => p.kind === 'full') ?? null
  }

  return {
    open,
    registerPanel,
    getDefinition,
    openPanel,
    closePanel,
    setPanelTitle,
    togglePin,
    minimizePanel,
    restorePanel,
    dismissUnpinned,
    fullPanel,
  }
}

/** The app's panels. */
export const panels = createPanelRegistry()
