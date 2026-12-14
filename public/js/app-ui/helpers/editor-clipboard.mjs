// Cut, Copy, Paste and Select all for a markdown editor, for its right-click
// menu. The text is markdown, so pasting is always plain text.
import { sendToClipboard } from '../../custom-ui/util.mjs'
import {
  focusEditor,
  holdEditor,
  insertIntoEditor,
  releaseEditor,
} from './editor-targets.mjs'

function textareaOf(editor) {
  return document.querySelector(`[data-editor="${editor}"]`)
}

function selection(textarea) {
  const start = textarea.selectionStart ?? 0
  const end = textarea.selectionEnd ?? start
  return { start, end, text: textarea.value.slice(start, end) }
}

/**
 * Runs one clipboard action on an editor. The editor stays open while the
 * clipboard answers, then gets focus back.
 *
 * @param {string} editor - Editor id
 * @param {'cut'|'copy'|'paste'|'select-all'} action
 * @param {{ state?: object, clipboard?: object }} [options] - `state` shows
 *   a notification when the browser refuses the clipboard
 * @returns {Promise<boolean>} Whether the action did anything
 */
export async function editorClipboard(
  editor,
  action,
  { state, clipboard = globalThis.navigator?.clipboard } = {},
) {
  const textarea = textareaOf(editor)
  if (!textarea) return false
  holdEditor(editor, 'clipboard')
  try {
    const { start, end, text } = selection(textarea)
    if (action === 'select-all') {
      focusEditor(editor)
      textarea.setSelectionRange(0, textarea.value.length)
      return true
    }
    if (action === 'copy' || action === 'cut') {
      if (!text) return false
      const copied = clipboard?.writeText
        ? await clipboard.writeText(text).then(
            () => true,
            () => sendToClipboard(text),
          )
        : await sendToClipboard(text)
      if (!copied) {
        state?.notify('The browser did not allow copying. Use Ctrl+C.', {
          level: 'error',
        })
        return false
      }
      if (action === 'cut') {
        textarea.setSelectionRange(start, end)
        insertIntoEditor(editor, '')
      }
      return true
    }
    if (action === 'paste') {
      let pasted = null
      try {
        pasted = clipboard?.readText ? await clipboard.readText() : null
      } catch {
        pasted = null
      }
      if (pasted === null) {
        state?.notify(
          'The browser does not let pages read the clipboard here. Use Ctrl+V.',
          { level: 'error' },
        )
        return false
      }
      textarea.setSelectionRange(start, end)
      insertIntoEditor(editor, pasted)
      return true
    }
    return false
  } finally {
    releaseEditor(editor, 'clipboard')
    if (action !== 'cut' && action !== 'paste' && action !== 'select-all') {
      focusEditor(editor)
    }
  }
}

/** The clipboard items of an editor's right-click menu, after a divider. */
export function clipboardItems(editor, state) {
  const run = (action) => () => editorClipboard(editor, action, { state })
  return [
    {
      id: 'clipboard-cut',
      label: 'Cut',
      icon: 'cut',
      run: run('cut'),
      dividerBefore: true,
    },
    { id: 'clipboard-copy', label: 'Copy', icon: 'copy', run: run('copy') },
    {
      id: 'clipboard-paste',
      label: 'Paste',
      icon: 'paste',
      run: run('paste'),
    },
    {
      id: 'clipboard-select-all',
      label: 'Select all',
      icon: 'select-all',
      run: run('select-all'),
    },
  ]
}
