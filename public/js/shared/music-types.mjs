// Music types in the campaign sound library, shared by server and client.
//
// A track may store its type. Older entries (the old DM tools app wrote
// `{ label, path }` in `bgms`) get one from their tags or a word of their file
// name, so an existing campaign sorts itself without edits.

/** The types a music track can have, in the order pickers list them. */
export const MUSIC_TYPES = [
  'exploration',
  'combat',
  'boss',
  'town',
  'tension',
  'calm',
]

/** Other words that mean a type, in tags and file names. */
const TYPE_ALIASES = {
  exploration: 'exploration',
  explore: 'exploration',
  travel: 'exploration',
  adventure: 'exploration',
  combat: 'combat',
  battle: 'combat',
  fight: 'combat',
  boss: 'boss',
  town: 'town',
  city: 'town',
  village: 'town',
  tavern: 'town',
  tension: 'tension',
  suspense: 'tension',
  creepy: 'tension',
  calm: 'calm',
  peaceful: 'calm',
  rest: 'calm',
}

/** Words dropped from labels made from file names. */
const LABEL_NOISE = new Set(['bgm', 'music', 'ost'])

/**
 * The music type a word stands for, or '' when it names none.
 * @param {string} word
 * @returns {string}
 */
export function musicTypeFromWord(word) {
  return (
    TYPE_ALIASES[
      String(word ?? '')
        .trim()
        .toLowerCase()
    ] ?? ''
  )
}

/**
 * The type of a track with no stored type: from the first tag that names one,
 * else from the first word of its file name that does, else ''.
 *
 * @param {string} path - Path under `audio/`
 * @param {string[]} [tags]
 * @returns {string}
 */
export function inferMusicType(path, tags = []) {
  for (const tag of Array.isArray(tags) ? tags : []) {
    const type = musicTypeFromWord(tag)
    if (type) return type
  }
  const file =
    String(path ?? '')
      .split('/')
      .pop() ?? ''
  const stem = file.replace(/\.[^.]+$/, '')
  for (const word of stem.split(/[-_\s.]+/)) {
    const type = musicTypeFromWord(word)
    if (type) return type
  }
  return ''
}

/**
 * A readable label from a track's file name without its extension, leaving
 * out words like `bgm`. `bgm-seedy-harbor-nights` → `Seedy Harbor Nights`
 *
 * @param {string} name
 * @returns {string}
 */
export function trackLabelFromName(name) {
  const words = String(name ?? '')
    .split(/[-_\s]+/)
    .filter(Boolean)
  const kept = words.filter((word) => !LABEL_NOISE.has(word.toLowerCase()))
  return (kept.length ? kept : words)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ')
}
