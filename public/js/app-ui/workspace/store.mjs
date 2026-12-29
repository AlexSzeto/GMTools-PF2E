// Minimal observable value with the same `value` / `subscribe` shape as
// custom-ui's `currentTheme`, so one hook serves both.
import { useEffect, useState } from 'preact/hooks'

/**
 * Creates an observable value.
 *
 * @template T
 * @param {T} initial - Starting value
 * @returns {{ value: T, subscribe: (listener: (value: T) => void) => () => void }}
 */
export function createStore(initial) {
  let current = initial
  const listeners = new Set()
  return {
    get value() {
      return current
    },
    set value(next) {
      current = next
      for (const listener of [...listeners]) listener(next)
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

/**
 * Re-renders the calling component whenever `store` changes.
 *
 * @template T
 * @param {{ value: T, subscribe: Function }} store
 * @returns {T} The store's current value
 */
export function useStore(store) {
  const [, setTick] = useState(0)
  useEffect(() => store.subscribe(() => setTick((tick) => tick + 1)), [store])
  return store.value
}

const NO_LAYOUT = createStore(null)

/**
 * Whether the workspace's open layout is locked: its panels keep their
 * places (see `isLocked` in workspace-state.mjs). Re-renders when it changes.
 *
 * @param {{ campaignLayout?: object }} state - Workspace state
 */
export function useLayoutLocked(state) {
  return useStore(state.campaignLayout ?? NO_LAYOUT)?.locked === true
}
