/**
 * Combat service: the initiative list the GM runs. The state lives in GM
 * data beside the player display; listeners hear about every change. The
 * players' turn order is a smaller view of it (see `turnOrder`).
 */
import { sanitize } from '../../core/sanitizer.mjs'
import {
  dropRetiredCombatFields,
  gmDataSchema,
  validateGmDataProperty,
} from '../gm-data/sanitizer.mjs'
import { turnOrder } from '../../../public/js/shared/combat-format.mjs'

/** A combat update that does not fit (HTTP 400). */
export class CombatError extends Error {
  constructor(message) {
    super(message)
    this.status = 400
  }
}

/**
 * @param {{ gmData: ReturnType<import('../gm-data/service.mjs').createGmDataService> }} deps
 */
export function createCombatService({ gmData }) {
  const listeners = new Set()

  /** @returns {{ active: boolean, turn: number, entries: Object[] }} */
  function get() {
    return gmData.get().combat
  }

  /**
   * Replace the whole combat state and tell every listener.
   * @param {*} combat
   * @returns {Object} The stored state
   * @throws {CombatError} When it does not fit
   */
  function save(combat) {
    if (!combat || typeof combat !== 'object' || Array.isArray(combat)) {
      throw new CombatError('A combat is an object.')
    }
    const next = JSON.parse(JSON.stringify(combat))
    // A window opened before rounds were dropped still sends one, and an
    // entry saved by a build that kept AC and Perception still has them.
    dropRetiredCombatFields(next)
    sanitize(next, gmDataSchema.properties.combat)
    const { valid, errors } = validateGmDataProperty('combat', next)
    if (!valid) {
      const detail = errors
        .map((e) =>
          e.keyword === 'additionalProperties'
            ? `unknown field "${e.params.additionalProperty}"`
            : `${e.instancePath.slice(1) || 'combat'} ${e.message}`,
        )
        .join('; ')
      throw new CombatError(`Invalid combat: ${detail}`)
    }
    const ids = new Set(next.entries.map((entry) => entry.id))
    if (ids.size !== next.entries.length) {
      throw new CombatError('Two combat entries share an id.')
    }
    if (next.entries.length === 0) next.turn = 0
    else if (next.turn >= next.entries.length) {
      throw new CombatError('The turn points past the last entry.')
    }
    const saved = gmData.setProperty('combat', next).combat
    for (const listener of listeners) {
      try {
        listener(saved)
      } catch {
        // A broken listener (a closed stream) must not stop the others.
      }
    }
    return saved
  }

  /** @returns {ReturnType<typeof turnOrder>} What the players see */
  function getTurnOrder() {
    return turnOrder(get())
  }

  /**
   * @param {(state: Object) => void} listener
   * @returns {() => void} Stops listening
   */
  function subscribe(listener) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  return { get, save, getTurnOrder, subscribe }
}
