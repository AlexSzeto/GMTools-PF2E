// Textareas for editing a snippet or a whole document.
import { html } from 'htm/preact'
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import {
  isEditorHeld,
  newEditorId,
  registerEditorTarget,
} from '../helpers/editor-targets.mjs'
import { caretPoint, openHelperMenu } from '../helpers/helper-menu.mjs'

function editorClass(theme, whole) {
  return css`
    display: block;
    width: 100%;
    resize: vertical;
    min-height: ${whole ? '60vh' : '2.5em'};
    padding: ${theme.spacing.medium.padding};
    font-family: ${theme.monotype.fontFamily};
    font-size: ${theme.monotype.fontSize.medium};
    line-height: 1.5;
    color: ${theme.colors.text.primary};
    background: ${theme.colors.background.secondary};
    border: 1px solid ${theme.colors.border.focus};
    border-radius: ${theme.border.radius.small};
    outline: none;
  `
}

/** Grows a textarea to fit its text. */
function fit(textarea) {
  if (!textarea) return
  textarea.style.height = 'auto'
  textarea.style.height = `${textarea.scrollHeight + 2}px`
}

/**
 * A markdown textarea that grows with its text.
 *
 * @param {object} props
 * @param {string} props.value
 * @param {(value: string) => void} props.onInput
 * @param {() => void} [props.onFinish] - Escape or leaving the textarea
 * @param {() => void} [props.onAccept] - Ctrl+Enter (or Cmd+Enter): accept
 *   and save the edit
 * @param {boolean} [props.whole] - Whole-document editor (taller, no auto-finish on blur)
 * @param {boolean} [props.autoFocus]
 * @param {(textarea: HTMLTextAreaElement|null) => void} [props.textareaRef]
 * @param {string} [props.path] - The document being edited, for helpers that write links
 * @param {object} [props.state] - Workspace state, for helpers
 * @param {object} [props.registry] - Panel registry; with it, Ctrl+Space and
 *   a right-click open the writing helpers
 */
export function MarkdownEditor({
  value,
  onInput,
  onFinish,
  onAccept,
  whole = false,
  autoFocus = false,
  textareaRef,
  state,
  registry,
  path = '',
  ...rest
}) {
  const ref = useRef(null)
  const id = useRef(null)
  if (!id.current) id.current = newEditorId()
  // Helpers call the latest handlers, not the ones from the first render.
  const latest = useRef({})
  latest.current = { onInput, onFinish }
  useLayoutEffect(() => fit(ref.current), [value])
  useEffect(
    () =>
      registerEditorTarget(id.current, {
        textarea: () => ref.current,
        input: (next) => latest.current.onInput(next),
        finish: whole ? undefined : () => latest.current.onFinish?.(),
        path,
      }),
    [path],
  )
  useEffect(() => {
    textareaRef?.(ref.current)
    if (autoFocus && ref.current) {
      ref.current.focus()
      const end = ref.current.value.length
      ref.current.setSelectionRange?.(end, end)
    }
    return () => textareaRef?.(null)
  }, [])
  const helpersAt = (point) =>
    registry &&
    openHelperMenu({ editor: id.current, ...point, state, registry })
  const onKeyDown = (event) => {
    if (event.ctrlKey && (event.key === ' ' || event.code === 'Space')) {
      event.preventDefault()
      helpersAt(caretPoint(event.currentTarget))
      return
    }
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && onAccept) {
      event.preventDefault()
      event.stopPropagation()
      onAccept()
      return
    }
    if (event.key === 'Escape' && onFinish) {
      event.preventDefault()
      event.stopPropagation()
      onFinish()
    }
  }
  const onContextMenu = (event) => {
    if (!registry) return
    event.preventDefault()
    event.stopPropagation()
    helpersAt({ x: event.clientX, y: event.clientY })
  }
  // Leaving the textarea finishes a snippet, unless a helper it started is
  // open (the helper menu or panel took focus).
  const onBlur = () => {
    setTimeout(() => {
      if (isEditorHeld(id.current)) return
      if (ref.current && ref.current === document.activeElement) return
      latest.current.onFinish?.()
    }, 0)
  }
  return html`<textarea
    ref=${ref}
    class=${editorClass(currentTheme.value, whole)}
    value=${value}
    spellcheck=${true}
    onInput=${(event) => onInput(event.target.value)}
    onKeyDown=${onKeyDown}
    onBlur=${whole || !onFinish ? undefined : onBlur}
    onContextMenu=${onContextMenu}
    data-editor=${id.current}
    ...${rest}
  />`
}
