// The top menu's order and names, in one place so a rename is one edit.
// Each item is a top-level button (`entry`: a registered menu entry's id)
// or a group (`id`, `label`, `icon`, `items`) that opens a menu of entries.
// `label` replaces the registered entry's own label in the menu. Every entry
// carries one, so another page (the map editor) can list the workspace's
// entries, for their keyboard shortcuts, from this layout alone.
import { SHARED_MENU_ENTRIES } from '../../shared/shortcut-pages.mjs'

/** The top menu, left to right. */
export const TOP_MENU = Object.freeze([
  { entry: 'panel:shortcuts', label: 'Shortcuts' },
  {
    id: 'system',
    label: 'System',
    icon: 'cog',
    items: [
      { entry: 'panel:settings', label: 'Settings' },
      { entry: 'panel:statistics', label: 'Statistics' },
    ],
  },
  {
    id: 'assets',
    label: 'Assets',
    icon: 'image',
    items: [
      { entry: 'images', label: 'Images' },
      { entry: 'sound', label: 'Audio' },
      { entry: 'map-editor', label: 'Map Editor' },
    ],
  },
  {
    id: 'reference',
    label: 'Reference',
    icon: 'book',
    items: [
      { entry: 'document-search', label: 'Search Documents' },
      { entry: 'rules', label: 'Search Rules' },
      { entry: 'rulebook', label: 'Rulebook' },
      { entry: 'card-grid', label: 'Card Grid' },
      { entry: 'panel:new-document', label: 'New Document…' },
      { entry: 'new-homebrew', label: 'New Homebrew…' },
    ],
  },
  {
    id: 'table',
    label: 'Table',
    icon: 'dice-5',
    items: [
      { entry: 'player-display', label: 'Visuals' },
      { entry: 'mixer', label: 'Mixer' },
      { entry: 'initiative', label: 'Initiative' },
      { entry: 'party', label: 'Party' },
    ],
  },
])

/**
 * The menu entries both pages (the workspace and the map editor) have, with
 * the same ids, so one combination opens them on either. Kept in
 * `shared/shortcut-pages.mjs`, where the server reads it too.
 */
export const SHARED_ENTRIES = SHARED_MENU_ENTRIES

/**
 * A layout's entries as the layout itself names them, in menu order, each
 * with its group's label: what a page lists of another page's menu.
 *
 * @param {readonly object[]} [layout]
 * @returns {{ id: string, label: string, group?: string }[]}
 */
export function layoutEntries(layout = TOP_MENU) {
  return layout.flatMap((item) =>
    item.entry
      ? [{ id: item.entry, label: item.label ?? item.entry }]
      : item.items.map(({ entry, label }) => ({
          id: entry,
          label: label ?? entry,
          group: item.label,
        })),
  )
}

/**
 * The menu to draw from the registered entries: `{ entry }` buttons and
 * `{ group, items }` groups, each entry with its label as `TOP_MENU` names
 * it. A group with no registered entry is left out, and registered entries
 * `TOP_MENU` does not place follow as buttons of their own.
 *
 * @param {{ id: string, label: string }[]} entries - The registered entries
 * @param {readonly object[]} [layout]
 */
export function arrangeMenu(entries, layout = TOP_MENU) {
  const byId = new Map(entries.map((entry) => [entry.id, entry]))
  const placed = new Set()
  const take = ({ entry, label }) => {
    const found = byId.get(entry)
    if (!found) return null
    placed.add(entry)
    return label ? { ...found, label } : found
  }
  const menu = []
  for (const item of layout) {
    if (item.entry) {
      const entry = take(item)
      if (entry) menu.push({ entry })
      continue
    }
    const items = item.items.map(take).filter(Boolean)
    if (items.length) menu.push({ group: item, items })
  }
  for (const entry of entries) {
    if (!placed.has(entry.id)) menu.push({ entry })
  }
  return menu
}

/**
 * Every menu entry in the order the menu shows them, each with the label the
 * menu gives it: the groups' entries in place, then the buttons'.
 *
 * @param {{ id: string, label: string }[]} entries - The registered entries
 * @param {readonly object[]} [layout]
 * @returns {{ id: string, label: string, group?: string }[]}
 */
export function menuEntriesInOrder(entries, layout = TOP_MENU) {
  return arrangeMenu(entries, layout).flatMap(({ entry, group, items }) =>
    entry ? [entry] : items.map((item) => ({ ...item, group: group.label })),
  )
}
