/**
 * Player display service: what the players' screen shows (a background, a
 * left and a right portrait, and whether the background covers the screen).
 * The state lives in GM data; listeners hear about every change.
 */
import { validateGmDataProperty } from '../gm-data/sanitizer.mjs'

/** The image slots of the display, in screen order. */
export const DISPLAY_SLOTS = ['background', 'left', 'right']

/** A player display update that does not fit (HTTP 400). */
export class PlayerDisplayError extends Error {
  constructor(message) {
    super(message)
    this.status = 400
  }
}

/**
 * Whether `value` is '' or a path that stays inside the campaign's images/
 * folder (relative, forward slashes, no `..` segment).
 * @param {string} value
 */
export function isImageSlotPath(value) {
  if (value === '') return true
  if (value.startsWith('/') || value.includes('\\') || value.includes('\0'))
    return false
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return false
  return value.split('/').every((part) => part !== '..' && part !== '')
}

/**
 * @param {{ gmData: ReturnType<import('../gm-data/service.mjs').createGmDataService> }} deps
 */
export function createPlayerDisplayService({ gmData }) {
  const listeners = new Set()

  /** @returns {{ background: string, left: string, right: string, cover: boolean }} */
  function get() {
    return gmData.get().display
  }

  /**
   * Change some of the display's fields and tell every listener.
   * @param {*} partial - `{ background?, left?, right?, cover? }`
   * @returns {Object} The new state
   * @throws {PlayerDisplayError} When the update does not fit
   */
  function update(partial) {
    if (!partial || typeof partial !== 'object' || Array.isArray(partial)) {
      throw new PlayerDisplayError('A display update is an object.')
    }
    const next = { ...get(), ...partial }
    const { valid, errors } = validateGmDataProperty('display', next)
    if (!valid) {
      const detail = errors
        .map((e) =>
          e.keyword === 'additionalProperties'
            ? `unknown field "${e.params.additionalProperty}"`
            : `${e.instancePath.slice(1) || 'display'} ${e.message}`,
        )
        .join('; ')
      throw new PlayerDisplayError(`Invalid display update: ${detail}`)
    }
    for (const slot of DISPLAY_SLOTS) {
      if (!isImageSlotPath(next[slot])) {
        throw new PlayerDisplayError(
          `The ${slot} image must be a path inside the campaign's images folder.`,
        )
      }
    }
    const saved = gmData.setProperty('display', next).display
    for (const listener of listeners) {
      try {
        listener(saved)
      } catch {
        // A broken listener (a closed stream) must not stop the others.
      }
    }
    return saved
  }

  /**
   * @param {(state: Object) => void} listener
   * @returns {() => void} Stops listening
   */
  function subscribe(listener) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  return { get, update, subscribe }
}
