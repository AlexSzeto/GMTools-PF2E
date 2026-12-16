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
 * @property {{ path: string, label: string, type?: string|null }[]} documents
 */

/**
 * Groups documents for the file browser: Favorites first, then one group per
 * type (suggested types in their fixed order, other types alphabetically),
 * then Uncategorized. A favorite is listed under Favorites and also in its
 * own type's group (or Uncategorized). Within each group favorites come
 * first, then the rest, each in the order of the document list. Empty groups
 * are left out.
 *
 * @param {{ path: string, label: string, type?: string|null }[]} documents
 * @param {string[]} [favorites] - Document paths
 * @returns {DocumentGroup[]}
 */
export function groupDocuments(documents, favorites = []) {
  const starred = new Set(favorites)
  const favoriteDocs = []
  const byType = new Map()
  const untyped = []
  for (const doc of documents) {
    if (starred.has(doc.path)) favoriteDocs.push(doc)
    if (doc.type) {
      if (!byType.has(doc.type)) byType.set(doc.type, [])
      byType.get(doc.type).push(doc)
    } else untyped.push(doc)
  }
  // A stable split, so each half keeps the document list's order.
  const favoritesFirst = (docs) => [
    ...docs.filter((doc) => starred.has(doc.path)),
    ...docs.filter((doc) => !starred.has(doc.path)),
  ]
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
        documents: favoritesFirst(byType.get(type)),
      }
    }),
    {
      id: 'uncategorized',
      label: 'Uncategorized',
      icon: 'file',
      documents: favoritesFirst(untyped),
    },
  ]
  return groups.filter((group) => group.documents.length > 0)
}
