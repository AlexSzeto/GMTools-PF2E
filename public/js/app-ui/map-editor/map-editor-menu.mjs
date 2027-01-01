/**
 * The map editor's top bar, in a module of its own (no 3D, no page) so the
 * workspace's Settings can list the map editor's menu entries for their
 * keyboard shortcuts without loading the editor.
 */

/**
 * The map's layers: what can be edited, one at a time, and the right-hand
 * column's title and list for each.
 */
export const LAYERS = Object.freeze([
  { id: 'tiles', label: 'Tiles', icon: 'grid-alt' },
  { id: 'props', label: 'Props', icon: 'chair' },
  { id: 'labels', label: 'Labels', icon: 'tag' },
])

/**
 * The top bar's order: Shortcuts and the System menu (Settings,
 * Statistics) as in the workspace, then Workspace, Tiles Inventory (its
 * entry keeps the id `placed-tiles`), Export Image and the Layers menu.
 */
export const MAP_EDITOR_MENU = Object.freeze([
  { entry: 'panel:shortcuts' },
  {
    id: 'system',
    label: 'System',
    icon: 'cog',
    items: [{ entry: 'panel:settings' }, { entry: 'panel:statistics' }],
  },
  { entry: 'workspace' },
  { entry: 'placed-tiles' },
  { entry: 'export-image' },
  {
    id: 'layers',
    label: 'Layers',
    icon: 'layers',
    items: LAYERS.map((layer) => ({ entry: `layer:${layer.id}` })),
  },
])

/**
 * The map editor's own menu entries (not Shortcuts, Settings and
 * Statistics, which both pages share), in menu order, with the group they
 * sit in.
 *
 * @type {readonly { id: string, label: string, group?: string }[]}
 */
export const MAP_EDITOR_ENTRIES = Object.freeze([
  { id: 'workspace', label: 'Workspace' },
  { id: 'placed-tiles', label: 'Tiles Inventory' },
  { id: 'export-image', label: 'Export Image' },
  ...LAYERS.map((layer) => ({
    id: `layer:${layer.id}`,
    label: layer.label,
    group: 'Layers',
  })),
])
