// Textareas for editing a snippet or a whole document.
import { html } from 'htm/preact'
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'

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
 * @param {boolean} [props.whole] - Whole-document editor (taller, no auto-finish on blur)
 * @param {boolean} [props.autoFocus]
 * @param {(textarea: HTMLTextAreaElement|null) => void} [props.textareaRef]
 */
export function MarkdownEditor({
  value,
  onInput,
  onFinish,
  whole = false,
  autoFocus = false,
  textareaRef,
  ...rest
}) {
  const ref = useRef(null)
  useLayoutEffect(() => fit(ref.current), [value])
  useEffect(() => {
    textareaRef?.(ref.current)
    if (autoFocus && ref.current) {
      ref.current.focus()
      const end = ref.current.value.length
      ref.current.setSelectionRange?.(end, end)
    }
    return () => textareaRef?.(null)
  }, [])
  const onKeyDown = (event) => {
    if (event.key === 'Escape' && onFinish) {
      event.preventDefault()
      event.stopPropagation()
      onFinish()
    }
  }
  return html`<textarea
    ref=${ref}
    class=${editorClass(currentTheme.value, whole)}
    value=${value}
    spellcheck=${true}
    onInput=${(event) => onInput(event.target.value)}
    onKeyDown=${onKeyDown}
    onBlur=${whole ? undefined : onFinish}
    ...${rest}
  />`
}
