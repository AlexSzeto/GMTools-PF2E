// Which page a menu entry is on, and each page's hard-coded key
// combinations (the ones that are not menu shortcuts). Shared so the server
// refuses a clashing menu shortcut with the same lists the browser uses.

/**
 * The menu entries both pages (the workspace and the map editor) have, with
 * the same ids, so one combination opens them on either.
 */
export const SHARED_MENU_ENTRIES = Object.freeze([
  'panel:shortcuts',
  'panel:settings',
  'panel:statistics',
])

/** The map editor's own menu entries' ids; any other entry is the workspace's. */
export const MAP_EDITOR_MENU_ENTRIES = Object.freeze([
  'workspace',
  'placed-tiles',
  'export-image',
  'layer:tiles',
  'layer:props',
  'layer:labels',
])

/** The pages, as their names read in a refusal. */
export const PAGE_NAMES = Object.freeze({
  workspace: 'the workspace',
  'map-editor': 'the map editor',
})

/**
 * The pages a menu entry is on: both for a shared entry.
 *
 * @param {string} entry
 * @returns {('workspace'|'map-editor')[]}
 */
export function entryPages(entry) {
  if (SHARED_MENU_ENTRIES.includes(entry)) return ['workspace', 'map-editor']
  if (MAP_EDITOR_MENU_ENTRIES.includes(entry)) return ['map-editor']
  return ['workspace']
}

/** Whether two menu entries are ever on the same page. */
export function shareAPage(a, b) {
  const pages = entryPages(b)
  return entryPages(a).some((page) => pages.includes(page))
}

/**
 * The text fields' own editing keys, the browser's on both pages. Menu
 * shortcuts fire wherever focus is, so one of these would take the key
 * from every field.
 */
const TEXT_EDITING = Object.freeze([
  { keys: 'Ctrl+A', does: 'select all in a text field' },
  { keys: 'Ctrl+C', does: 'copy in a text field' },
  { keys: 'Ctrl+V', does: 'paste in a text field' },
  { keys: 'Ctrl+X', does: 'cut in a text field' },
  { keys: 'Ctrl+Z', does: 'undo in a text field' },
  { keys: 'Ctrl+Y', does: 'redo in a text field' },
  { keys: 'Ctrl+Shift+Z', does: 'redo in a text field' },
])

/**
 * Each page's hard-coded combinations with Ctrl or Alt, in the spelling of
 * `key-combo.mjs`, with what they do. Keys without Ctrl or Alt (R, D, V)
 * need no entry: a menu shortcut always has one of them. A page's own keys
 * come first, so a refusal names the page's use before the text fields'.
 */
export const HARD_KEYS = Object.freeze({
  workspace: Object.freeze([
    {
      keys: 'Ctrl+Enter',
      does: 'accept an edit or generate (document and snippet editors, card fields, the image, card and name prompts)',
    },
    { keys: 'Ctrl+Space', does: 'open the helper list in an editor' },
    ...TEXT_EDITING,
  ]),
  'map-editor': Object.freeze([
    { keys: 'Ctrl+Z', does: 'undo a map change' },
    { keys: 'Ctrl+Y', does: 'redo a map change' },
    { keys: 'Ctrl+Shift+Z', does: 'redo a map change' },
    { keys: 'Ctrl+Shift+O', does: 'optimize the selected tiles' },
    { keys: 'Ctrl+Shift+E', does: 'wall the selected floor' },
    ...TEXT_EDITING,
  ]),
})

/**
 * The hard-coded key on one of the entry's pages that uses `combo`, or
 * null.
 *
 * @param {string} entry
 * @param {string} combo - In `normalizeCombo`'s spelling
 * @returns {{ page: string, keys: string, does: string } | null}
 */
export function hardKeyClash(entry, combo) {
  for (const page of entryPages(entry)) {
    const hit = HARD_KEYS[page].find((key) => key.keys === combo)
    if (hit) return { page, ...hit }
  }
  return null
}
