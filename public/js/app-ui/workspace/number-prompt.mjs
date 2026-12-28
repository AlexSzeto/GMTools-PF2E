// A small pop-up that asks for one number, sized like the context menu and
// shown beside the control that opened it. Enter or a click outside applies
// the number typed (a click outside with nothing usable typed just closes
// it); Escape closes it. The Initiative panel uses it for HP and condition
// numbers.
import { html } from 'htm/preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { clampToViewport, menuOrigin } from './context-menu.mjs'
import { createStore, useStore } from './store.mjs'
import { pushPopupLayer } from './popup-layers.mjs'

/**
 * `{ x, y, label, placeholder?, hint?, signed?, align?, onSubmit }` or null.
 * `onSubmit(value)` gets a whole number.
 */
export const numberPrompt = createStore(null)

/**
 * Asks for a number at viewport coordinates. `signed` asks for a change
 * (`-5`, `+3`); without it, a plain number.
 */
export function showNumberPrompt({
  x,
  y,
  label,
  placeholder = '',
  hint = '',
  signed = false,
  align = 'left',
  onSubmit,
}) {
  numberPrompt.value = {
    x,
    y,
    label,
    placeholder,
    hint,
    signed,
    align,
    onSubmit,
  }
}

export function hideNumberPrompt() {
  numberPrompt.value = null
}

/**
 * The whole number typed, or null when it is not one. A signed prompt takes
 * `-5`, `+5` and `5`; a plain one takes `5` and `-5`.
 */
export function parsePromptNumber(text) {
  const trimmed = String(text ?? '')
    .trim()
    .replace(/^\u2212/, '-')
  if (!/^[+-]?\d{1,6}$/.test(trimmed)) return null
  return Number(trimmed)
}

function promptClass(theme) {
  return css`
    position: fixed;
    /* With the context menu: above modals, below select popovers. */
    z-index: 15000;
    width: 10em;
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.tiny.gap};
    padding: ${theme.spacing.small.padding};
    background: ${theme.colors.background.elevated};
    border: 1px solid ${theme.colors.border.secondary};
    border-radius: ${theme.border.radius.medium};
    box-shadow: ${theme.shadow.elevated};
    font-size: ${theme.typography.fontSize.small};
    color: ${theme.colors.text.primary};
    & label {
      color: ${theme.colors.text.secondary};
    }
    & input {
      width: 100%;
      box-sizing: border-box;
      font: inherit;
      font-variant-numeric: tabular-nums;
      padding: 2px 6px;
      color: ${theme.colors.text.primary};
      /* The themed inputs' border and background, with less padding. */
      background-color: ${theme.colors.background.tertiary};
      border: 2px ${theme.border.style} ${theme.colors.border.primary};
      border-radius: ${theme.border.radius.small};
      outline: none;
    }
    & input:focus {
      box-shadow: 0 0 0 2px ${theme.colors.primary.border};
    }
    & input[aria-invalid='true'] {
      border-color: ${theme.colors.danger.background};
    }
    & small {
      color: ${theme.colors.text.secondary};
    }
  `
}

/** Renders the open number prompt. Mount once, in the workspace shell. */
export function NumberPromptHost() {
  const prompt = useStore(numberPrompt)
  const ref = useRef(null)
  const [position, setPosition] = useState(null)
  const [text, setText] = useState('')
  const [invalid, setInvalid] = useState(false)
  // What is typed, for a click outside, which the effect below sees.
  const typed = useRef('')

  useLayoutEffect(() => {
    setText('')
    typed.current = ''
    setInvalid(false)
    if (!prompt) return setPosition(null)
    const rect = ref.current?.getBoundingClientRect() ?? { width: 0, height: 0 }
    setPosition(
      clampToViewport(menuOrigin(prompt, rect), rect, {
        width: window.innerWidth,
        height: window.innerHeight,
      }),
    )
  }, [prompt])

  // Focus once it is placed: until then it is hidden, and a hidden field
  // cannot take the focus.
  useLayoutEffect(() => {
    if (prompt && position) ref.current?.querySelector('input')?.focus()
  }, [prompt, position])

  // A popup panel under this one must not take a click in it for a click
  // outside (see popup-layers.mjs). This closes itself, so it is unmanaged.
  useEffect(() => {
    if (!prompt) return
    return pushPopupLayer({ element: () => ref.current, managed: false })
  }, [prompt])

  useEffect(() => {
    if (!prompt) return
    const onMouseDown = (event) => {
      if (ref.current?.contains(event.target)) return
      const value = parsePromptNumber(typed.current)
      hideNumberPrompt()
      if (value !== null) prompt.onSubmit(value)
    }
    document.addEventListener('mousedown', onMouseDown, true)
    return () => document.removeEventListener('mousedown', onMouseDown, true)
  }, [prompt])

  if (!prompt) return null

  const submit = () => {
    const value = parsePromptNumber(text)
    if (value === null) {
      setInvalid(true)
      return
    }
    hideNumberPrompt()
    prompt.onSubmit(value)
  }

  return html`<div
    ref=${ref}
    class=${promptClass(currentTheme.value)}
    role="dialog"
    aria-label=${prompt.label}
    data-number-prompt
    style=${
      position
        ? { left: `${position.x}px`, top: `${position.y}px` }
        : { left: `${prompt.x}px`, top: `${prompt.y}px`, visibility: 'hidden' }
    }
  >
    <label for="number-prompt-input">${prompt.label}</label>
    <input
      id="number-prompt-input"
      type="text"
      inputmode=${prompt.signed ? 'text' : 'numeric'}
      autocomplete="off"
      placeholder=${prompt.placeholder}
      aria-invalid=${invalid ? 'true' : 'false'}
      value=${text}
      onInput=${(e) => {
        typed.current = e.target.value
        setText(e.target.value)
        setInvalid(false)
      }}
      onKeyDown=${(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          submit()
        } else if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          hideNumberPrompt()
        }
      }}
    />
    ${prompt.hint && html`<small>${prompt.hint}</small>`}
  </div>`
}
