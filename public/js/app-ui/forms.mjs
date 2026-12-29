// Save/Revert form state for a persistent record (the client rules' "Save/
// Revert pattern"): the form's values, the saved values they started from,
// and which of Save, Revert and Delete can be pressed.
import { useState } from 'preact/hooks'

/**
 * The form state of one record.
 *
 * @template T
 * @param {T} saved - The record as saved (or the blank values of a new one)
 * @returns {{
 *   data: T,
 *   saved: T,
 *   dirty: boolean,
 *   set: (patch: Partial<T>) => void,
 *   markSaved: (next: T) => void,
 *   revert: () => void,
 * }}
 */
export function useFormRecord(saved) {
  const [baseline, setBaseline] = useState(saved)
  const [data, setData] = useState(saved)
  return {
    data,
    saved: baseline,
    dirty: JSON.stringify(data) !== JSON.stringify(baseline),
    set: (patch) => setData((current) => ({ ...current, ...patch })),
    markSaved: (next) => {
      setBaseline(next)
      setData(next)
    },
    revert: () => setData(baseline),
  }
}

/**
 * Which form buttons are enabled. Save needs a change; Revert needs a saved
 * baseline and a change; Delete needs a saved record.
 *
 * @param {boolean} recorded - Whether the record has been saved
 * @param {boolean} dirty - Whether the form differs from it
 */
export function formButtonStates(recorded, dirty) {
  return {
    saveEnabled: dirty,
    revertEnabled: recorded && dirty,
    deleteEnabled: recorded,
  }
}
