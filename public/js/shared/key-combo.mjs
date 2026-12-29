// Key combinations for shortcuts, spelled one way everywhere: modifiers in
// the order Ctrl, Alt, Shift, then the key ("Ctrl+Shift+F"). Shared so the
// browser and the server agree on the spelling and on what is refused.

const MODIFIERS = ['Ctrl', 'Alt', 'Shift']

/** Keys that only modify another key; pressed alone they make no combination. */
const MODIFIER_KEYS = new Set([
  'Control',
  'Alt',
  'AltGraph',
  'Shift',
  'Meta',
  'OS',
])

/**
 * Combinations Chrome keeps for itself: a page never sees them, so a
 * shortcut on one would never fire.
 */
export const BROWSER_RESERVED = Object.freeze([
  'Ctrl+N',
  'Ctrl+Shift+N',
  'Ctrl+T',
  'Ctrl+Shift+T',
  'Ctrl+W',
  'Ctrl+Shift+W',
  'Ctrl+Tab',
  'Ctrl+Shift+Tab',
])

/** Names for keys whose `event.key` is unclear on its own. */
const KEY_NAMES = { ' ': 'Space', Esc: 'Escape' }

/**
 * The key part of a combination: a letter or digit from `code`, so Shift
 * and the keyboard layout don't change it; otherwise the key's own name.
 *
 * @param {{ key?: string, code?: string }} event
 */
function keyOf({ key = '', code = '' }) {
  const letter = /^Key([A-Z])$/.exec(code)
  if (letter) return letter[1]
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(code)
  if (digit) return digit[1]
  if (KEY_NAMES[key]) return KEY_NAMES[key]
  return key.length === 1 ? key.toUpperCase() : key
}

/**
 * The combination a keydown makes, or null for a modifier pressed alone or
 * for a combination with the Command (Meta) key, which shortcuts don't use.
 *
 * @param {{ key?: string, code?: string, ctrlKey?: boolean, altKey?: boolean, shiftKey?: boolean, metaKey?: boolean }} event
 * @returns {string | null}
 */
export function comboFromEvent(event) {
  if (!event?.key || MODIFIER_KEYS.has(event.key) || event.metaKey) return null
  const key = keyOf(event)
  if (!key) return null
  return [
    event.ctrlKey && 'Ctrl',
    event.altKey && 'Alt',
    event.shiftKey && 'Shift',
    key,
  ]
    .filter(Boolean)
    .join('+')
}

/**
 * One spelling for a combination typed in any order or case
 * ("shift+ctrl+f" → "Ctrl+Shift+F"), or null when it has no key or names a
 * modifier twice.
 *
 * @param {string} text
 * @returns {string | null}
 */
export function normalizeCombo(text) {
  if (typeof text !== 'string') return null
  const parts = text
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean)
  if (!parts.length) return null
  const held = new Set()
  let key = null
  for (const part of parts) {
    const lower = part.toLowerCase()
    const modifier = MODIFIERS.find(
      (m) => m.toLowerCase() === lower || (m === 'Ctrl' && lower === 'control'),
    )
    if (modifier) {
      if (held.has(modifier)) return null
      held.add(modifier)
      continue
    }
    if (key !== null) return null
    key = part.length === 1 ? part.toUpperCase() : part
    key = /^f\d{1,2}$/i.test(key) ? key.toUpperCase() : key
  }
  if (key === null) return null
  return [...MODIFIERS.filter((m) => held.has(m)), key].join('+')
}

/**
 * Why a combination can't be a shortcut, or null when it can.
 *
 * @param {string} combo - A combination as `normalizeCombo` spells it
 * @returns {string | null}
 */
export function comboProblem(combo) {
  const normal = normalizeCombo(combo)
  if (!normal) return `"${combo}" isn't a key combination.`
  if (!/(^|\+)(Ctrl|Alt)\+/.test(normal)) {
    return `${normal} needs Ctrl or Alt, or it would fire while typing.`
  }
  if (BROWSER_RESERVED.includes(normal)) {
    return `The browser keeps ${normal} for itself, so the page never sees it.`
  }
  return null
}
