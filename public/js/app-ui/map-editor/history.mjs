/**
 * Undo and redo for the map editor: snapshots of the map, the newest last.
 */

/** How many steps back undo can go. */
export const HISTORY_LIMIT = 50

/**
 * @param {number} [limit]
 */
export function createHistory(limit = HISTORY_LIMIT) {
  const past = []
  const future = []
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

  return {
    /** Record `map` as the newest state; a repeat of the newest is skipped. */
    push(map) {
      if (past.length && same(past.at(-1), map)) return
      past.push(map)
      // The current state plus `limit` steps back.
      if (past.length > limit + 1) past.shift()
      future.length = 0
    },
    /** The state before the newest, or null. */
    undo() {
      if (past.length < 2) return null
      future.push(past.pop())
      return past.at(-1)
    },
    /** The state undo last left, or null. */
    redo() {
      if (!future.length) return null
      past.push(future.pop())
      return past.at(-1)
    },
    get canUndo() {
      return past.length > 1
    },
    get canRedo() {
      return future.length > 0
    },
  }
}
