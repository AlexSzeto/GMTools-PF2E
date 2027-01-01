/**
 * A search or filter field: custom-ui's `Input` with a plain X button
 * inside its border, at the right, that clears the text. The button is the
 * Input's embedded field button (`buttonProps`) in the `transparent` colour,
 * so it has no outline or background, and it shows only while there is
 * text. Every search and filter field in GM Tools uses this.
 */
import { html } from 'htm/preact'
import { Input } from '../custom-ui/io/input.mjs'

/**
 * @param {object} props - every `Input` prop, plus:
 * @param {string} props.value - the field's text
 * @param {() => void} props.onClear - empties the text (the caller's state)
 *
 * @example
 * <${SearchInput}
 *   label="Filter"
 *   value=${text}
 *   onInput=${(e) => setText(e.target.value)}
 *   onClear=${() => setText('')}
 * />
 */
export function SearchInput({ value, onClear, ...props }) {
  const clear = (event) => {
    onClear()
    // The field sits beside the button, in the same wrapper.
    event?.currentTarget?.parentElement?.querySelector('input')?.focus()
  }
  return html`<${Input}
    ...${props}
    value=${value}
    buttonProps=${
      value
        ? {
            icon: 'x',
            color: 'transparent',
            tooltip: 'clear',
            onClick: clear,
          }
        : undefined
    }
  />`
}
