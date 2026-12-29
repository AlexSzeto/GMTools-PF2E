// A value edited in place: the field a label turns into when clicked, in
// the Initiative panel and the lists built with ItemTable (see
// docs/list-conventions.md).
import { html } from 'htm/preact'
import { useLayoutEffect, useRef, useState } from 'preact/hooks'

/**
 * A value being edited in place: focused and selected as it opens. Enter or
 * a click outside (anything that takes the focus away) keeps the text,
 * Escape drops it. The text is its own, so an update from another window
 * does not overwrite what is being typed.
 *
 * `onfocusout` is written in lower case on purpose: the Preact the browser
 * loads (public/lib) never fires `onFocusOut` in Chrome.
 */
export function InlineEdit({
  value,
  label,
  placeholder,
  className = '',
  inputMode,
  onCommit,
  onCancel,
  ...rest
}) {
  const ref = useRef(null)
  const [text, setText] = useState(value)
  // Escape closes the field; the blur that follows must not save it.
  const cancelled = useRef(false)
  useLayoutEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])
  return html`<input
    ref=${ref}
    class=${`field ${className}`}
    aria-label=${label}
    placeholder=${placeholder}
    inputmode=${inputMode}
    autocomplete="off"
    value=${text}
    onInput=${(e) => setText(e.target.value)}
    onfocusout=${(e) => !cancelled.current && onCommit(e.target.value)}
    onKeyDown=${(e) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        e.target.blur()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        cancelled.current = true
        onCancel()
      }
    }}
    ...${rest}
  />`
}
