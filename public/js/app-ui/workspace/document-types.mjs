// Document types: the suggested types, how each is shown, and the grouping
// used by the file browser.

/** Suggested types, in the order the file browser shows their groups. */
export const DOCUMENT_TYPES = [
  {
    value: 'character',
    label: 'Character',
    plural: 'Characters',
    icon: 'user',
    fields: ['role', 'ancestry', 'faction', 'location'],
  },
  {
    value: 'location',
    label: 'Location',
    plural: 'Locations',
    icon: 'location',
    fields: ['region', 'ruler'],
  },
  {
    value: 'faction',
    label: 'Faction',
    plural: 'Factions',
    icon: 'group',
    fields: ['leader', 'base'],
  },
  {
    value: 'session',
    label: 'Session',
    plural: 'Sessions',
    icon: 'calendar',
    fields: ['date'],
  },
  { value: 'world', label: 'World', plural: 'World', icon: 'map', fields: [] },
  {
    value: 'item',
    label: 'Item',
    plural: 'Items',
    icon: 'archive-alt',
    fields: ['owner', 'level'],
  },
  // The catch-all for documents that fit no other type.
  { value: 'lore', label: 'Lore', plural: 'Lore', icon: 'globe', fields: [] },
]

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1)

/**
 * How a type is shown. A type that is not suggested is shown as written,
 * capitalized, with a tag icon.
 *
 * @param {string} type - Lower-case type
 * @returns {{ value: string, label: string, plural: string, icon: string, fields: string[] }}
 *   `fields` are the front matter keys a preview shows for the type
 */
export function typeInfo(type) {
  const known = DOCUMENT_TYPES.find((t) => t.value === type)
  if (known) return known
  const label = capitalize(type)
  return { value: type, label, plural: label, icon: 'tag', fields: [] }
}

/**
 * Options for a type picker: None, the suggested types, and the document's
 * own type when it is not one of them.
 *
 * @param {string|null} current
 * @returns {{ label: string, value: string }[]}
 */
export function typeOptions(current) {
  const options = [
    { label: 'None', value: '' },
    ...DOCUMENT_TYPES.map(({ label, value }) => ({ label, value })),
  ]
  if (current && !DOCUMENT_TYPES.some((t) => t.value === current)) {
    options.push({ label: typeInfo(current).label, value: current })
  }
  return options
}

/**
 * The types to suggest in a type field: the suggested types, then every
 * other type the campaign's documents use, alphabetically; lower-case and
 * each once.
 *
 * @param {{ type?: string|null }[]} [documents]
 * @returns {string[]}
 */
export function knownTypes(documents = []) {
  const suggested = DOCUMENT_TYPES.map((t) => t.value)
  const used = new Set()
  for (const doc of documents) {
    const type =
      typeof doc?.type === 'string' ? doc.type.trim().toLowerCase() : ''
    if (type && !suggested.includes(type)) used.add(type)
  }
  return [...suggested, ...[...used].sort()]
}

/**
 * @typedef {object} DocumentGroup
 * @property {string} id
 * @property {string} label
 * @property {string} icon
 * @property {string} [type] - The type its documents have ('' for
 *   Uncategorized); Favorites has none
 * @property {{ path: string, label: string, type?: string|null }[]} documents
 */

/**
 * Groups documents for the file browser: Favorites first, then one group per
 * type (suggested types in their fixed order, other types alphabetically),
 * then Uncategorized. A favorite is listed under Favorites and also in its
 * own type's group (or Uncategorized). Favorites are in the order they were
 * added or dragged to; every other group keeps the document list's order
 * (the GM's order, see `docs/documents.md`). Empty groups are left out.
 *
 * @param {{ path: string, label: string, type?: string|null }[]} documents
 * @param {string[]} [favorites] - Document paths
 * @returns {DocumentGroup[]}
 */
export function groupDocuments(documents, favorites = []) {
  const byPath = new Map(documents.map((doc) => [doc.path, doc]))
  const favoriteDocs = favorites.map((p) => byPath.get(p)).filter(Boolean)
  const byType = new Map()
  const untyped = []
  for (const doc of documents) {
    if (doc.type) {
      if (!byType.has(doc.type)) byType.set(doc.type, [])
      byType.get(doc.type).push(doc)
    } else untyped.push(doc)
  }
  const order = DOCUMENT_TYPES.map((t) => t.value)
  const types = [...byType.keys()].sort((a, b) => {
    const ia = order.indexOf(a)
    const ib = order.indexOf(b)
    if (ia !== -1 || ib !== -1) {
      return (ia === -1 ? Infinity : ia) - (ib === -1 ? Infinity : ib)
    }
    return a.localeCompare(b)
  })
  const groups = [
    {
      id: 'favorites',
      label: 'Favorites',
      icon: 'heart',
      documents: favoriteDocs,
    },
    ...types.map((type) => {
      const info = typeInfo(type)
      return {
        id: `type:${type}`,
        label: info.plural,
        icon: info.icon,
        type,
        documents: byType.get(type),
      }
    }),
    {
      id: 'uncategorized',
      label: 'Uncategorized',
      icon: 'file',
      type: '',
      documents: untyped,
    },
  ]
  return groups.filter((group) => group.documents.length > 0)
}

/**
 * `paths` with `moved` taken out and put back before `before`, or last when
 * `before` is null or not in the list.
 *
 * @param {string[]} paths
 * @param {string} moved
 * @param {string|null} before
 * @returns {string[]}
 */
export function movePath(paths, moved, before) {
  const rest = paths.filter((p) => p !== moved)
  const at = before === null ? -1 : rest.indexOf(before)
  if (at === -1) return [...rest, moved]
  return [...rest.slice(0, at), moved, ...rest.slice(at)]
}

/**
 * What dropping the document `dragged` in the documents list does: on a
 * row (`before`, a path) it goes before that row, on a group header
 * (`before` null) it goes last in that group.
 *
 * - In Favorites, the favorites are reordered, the document added when it
 *   was not one: `{ favorites }`.
 * - In its own type's group, the documents are reordered: `{ order }`, every
 *   document path in the new order.
 * - In another type's group, it takes that type, which puts it last there:
 *   `{ type }` ('' for Uncategorized).
 *
 * Null when the drop changes nothing.
 *
 * @param {{ documents: { path: string, type?: string|null }[], favorites: string[], dragged: { path: string, type?: string|null }, group: DocumentGroup, before: string|null }} drop
 * @returns {{ favorites: string[] }|{ order: string[] }|{ type: string }|null}
 */
export function documentDrop({ documents, favorites, dragged, group, before }) {
  if (before === dragged.path) return null
  const same = (a, b) => a.length === b.length && a.every((p, i) => p === b[i])
  if (group.id === 'favorites') {
    const next = movePath(favorites, dragged.path, before)
    return same(next, favorites) ? null : { favorites: next }
  }
  if ((dragged.type ?? '') === group.type) {
    const paths = documents.map((doc) => doc.path)
    // Last in the group is last in the whole list: no later document is in it.
    const next = movePath(paths, dragged.path, before)
    return same(next, paths) ? null : { order: next }
  }
  return { type: group.type }
}
