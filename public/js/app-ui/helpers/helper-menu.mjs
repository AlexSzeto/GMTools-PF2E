// The helper list, shown as a context menu next to the editor's cursor.
import { contextMenu, showContextMenu } from '../workspace/context-menu.mjs'
import { clipboardItems } from './editor-clipboard.mjs'
import { getHelpers } from './helper-registry.mjs'
import {
  focusEditor,
  holdEditor,
  isEditorHeld,
  releaseEditor,
} from './editor-targets.mjs'

/**
 * Where the cursor's line is in the viewport: the textarea's left edge and
 * the bottom of the line holding the cursor.
 *
 * @param {HTMLTextAreaElement} textarea
 */
export function caretPoint(textarea) {
  const rect = textarea.getBoundingClientRect()
  const style = window.getComputedStyle?.(textarea)
  const lineHeight =
    Number.parseFloat(style?.lineHeight) ||
    Number.parseFloat(style?.fontSize) * 1.5 ||
    20
  const paddingTop = Number.parseFloat(style?.paddingTop) || 0
  const before = textarea.value.slice(0, textarea.selectionStart ?? 0)
  const line = before.split('\n').length
  const y = rect.top + paddingTop + line * lineHeight - textarea.scrollTop
  return {
    x: rect.left + 16,
    y: Math.min(Math.max(y, rect.top), rect.bottom || y),
  }
}

/**
 * Opens the helper menu for an editor: the helpers (a helper with
 * `dividerBefore` starts a new group), then Cut, Copy, Paste and Select all
 * after a divider. The editor keeps focus and is held while the menu is
 * open; if no helper takes over, focus goes back to it.
 *
 * @param {{ editor: string, x: number, y: number, state: object, registry: object }} options
 * @returns {boolean} True: the menu always has the clipboard items
 */
export function openHelperMenu({ editor, x, y, state, registry }) {
  const list = getHelpers()
  holdEditor(editor, 'menu')
  showContextMenu({
    x,
    y,
    // The editor keeps focus, so its selected text stays highlighted.
    keepFocus: true,
    items: [
      ...list.map((helper) => ({
        id: helper.id,
        label: helper.label,
        icon: helper.icon,
        dividerBefore: helper.dividerBefore,
        run: () => helper.run({ editor, state, registry }),
      })),
      ...clipboardItems(editor, state),
    ],
  })
  const stop = contextMenu.subscribe((menu) => {
    if (menu) return
    stop()
    // A chosen helper runs right after the menu closes; keep the editor held
    // until then, so the blur from opening the menu does not finish it, and
    // give focus back only if the helper did not take over.
    setTimeout(() => {
      releaseEditor(editor, 'menu')
      if (!isEditorHeld(editor)) focusEditor(editor)
    }, 0)
  })
  return true
}
