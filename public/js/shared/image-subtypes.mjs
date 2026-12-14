// Image subtypes in the campaign image library, shared by server and client.
//
// A library entry may store its subtype. Older entries (the old DM tools app
// wrote `{ label, path, tags }`) get one from their tags or the first word of
// their file name, so an existing campaign sorts itself without edits.

/** The subtypes an image can have, in the order pickers list them. */
export const IMAGE_SUBTYPES = ['location', 'portrait', 'item', 'map']

/** Other words that mean a subtype, in tags and file name prefixes. */
const SUBTYPE_ALIASES = {
  location: 'location',
  locations: 'location',
  portrait: 'portrait',
  portraits: 'portrait',
  character: 'portrait',
  npc: 'portrait',
  pc: 'portrait',
  item: 'item',
  items: 'item',
  map: 'map',
  maps: 'map',
  battlemap: 'map',
}

/**
 * The subtype a word stands for, or '' when it names none.
 * @param {string} word
 * @returns {string}
 */
export function subtypeFromWord(word) {
  return (
    SUBTYPE_ALIASES[
      String(word ?? '')
        .trim()
        .toLowerCase()
    ] ?? ''
  )
}

/**
 * The subtype of an image with no stored subtype: from the first tag that
 * names one, else from the first word of its file name, else ''.
 *
 * @param {string} path - Path under `images/`
 * @param {string[]} [tags]
 * @returns {string}
 */
export function inferImageSubtype(path, tags = []) {
  for (const tag of Array.isArray(tags) ? tags : []) {
    const subtype = subtypeFromWord(tag)
    if (subtype) return subtype
  }
  const file =
    String(path ?? '')
      .split('/')
      .pop() ?? ''
  const firstWord = file.split(/[-_\s.]+/)[0]
  return subtypeFromWord(firstWord)
}

/**
 * A readable label from an image file name without its extension.
 * `location-old-mill` → `Location Old Mill`
 *
 * @param {string} name
 * @returns {string}
 */
export function imageLabelFromName(name) {
  return String(name ?? '')
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ')
}
