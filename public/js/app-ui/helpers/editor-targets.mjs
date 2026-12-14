// Open markdown editors that helpers can write into, by id.
//
// A helper records the editor it was started from. While it is open the
// editor is "held", so a snippet editor stays open even though focus moved
// into the helper's panel.

/**
 * id → { textarea: () => HTMLTextAreaElement|null, input: (value: string) => void,
 *        finish?: () => void, path?: string }
 * `path` is the document being edited, for helpers that write relative links.
 */
const targets = new Map()
/** id → Set of hold reasons */
const holds = new Map()
let nextId = 1

/** A new editor id. */
export function newEditorId() {
  return `editor-${nextId++}`
}

/** Makes an editor available to helpers. Returns the function that removes it. */
export function registerEditorTarget(id, target) {
  targets.set(id, target)
  return () => {
    if (targets.get(id) === target) targets.delete(id)
    holds.delete(id)
  }
}

/** Whether the editor is still open. */
export function hasEditor(id) {
  return targets.has(id)
}

/** The path of the document an editor edits, or ''. */
export function editorPath(id) {
  return targets.get(id)?.path ?? ''
}

/** Keeps an editor open for `reason` (a menu, a panel). */
export function holdEditor(id, reason) {
  if (!targets.has(id)) return
  if (!holds.has(id)) holds.set(id, new Set())
  holds.get(id).add(reason)
}

/** Ends one hold. */
export function releaseEditor(id, reason) {
  const reasons = holds.get(id)
  if (!reasons) return
  reasons.delete(reason)
  if (reasons.size === 0) holds.delete(id)
}

/** Whether anything holds the editor open. */
export function isEditorHeld(id) {
  return holds.has(id)
}

/** Puts focus back in the editor, with the cursor at `position` if given. */
export function focusEditor(id, position) {
  const textarea = targets.get(id)?.textarea()
  if (!textarea) return
  textarea.focus()
  if (position !== undefined) textarea.setSelectionRange?.(position, position)
}

/**
 * Replaces the editor's selection with `text`, reports the new value through
 * the editor's input handler and leaves the cursor after the text.
 *
 * @returns {boolean} False when the editor is gone
 */
export function insertIntoEditor(id, text) {
  const target = targets.get(id)
  const textarea = target?.textarea()
  if (!textarea) return false
  const value = textarea.value
  const start = textarea.selectionStart ?? value.length
  const end = textarea.selectionEnd ?? start
  const next = value.slice(0, start) + text + value.slice(end)
  const caret = start + text.length
  target.input(next)
  // The controlled textarea takes the new value on the next render, which
  // moves the cursor to the end; put it back after the inserted text.
  setTimeout(() => focusEditor(id, caret), 0)
  return true
}

/** The text selected in the editor, or '' when nothing is or it is gone. */
export function editorSelection(id) {
  const textarea = targets.get(id)?.textarea()
  if (!textarea) return ''
  const start = textarea.selectionStart ?? 0
  const end = textarea.selectionEnd ?? start
  return textarea.value.slice(start, end)
}

/** The editor's current text, or null when it is gone. */
export function editorText(id) {
  return targets.get(id)?.textarea()?.value ?? null
}

/**
 * Replaces the editor's whole text through its input handler.
 *
 * @returns {boolean} False when the editor is gone
 */
export function replaceEditorText(id, text) {
  const target = targets.get(id)
  if (!target?.textarea()) return false
  target.input(text)
  return true
}

/**
 * After a helper closes without inserting: give focus back to the editor if
 * nothing else took it, or finish a snippet editor if the GM moved on.
 */
export function settleEditor(id) {
  const target = targets.get(id)
  const textarea = target?.textarea()
  if (!textarea || isEditorHeld(id)) return
  const active = document.activeElement
  if (active === textarea) return
  if (!active || active === document.body) focusEditor(id)
  else target.finish?.()
}
