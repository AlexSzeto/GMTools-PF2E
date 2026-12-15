/**
 * error-panel.mjs – How the GM Tools editor shows an error inside a layout.
 *
 * Wraps custom-ui's `FormStatusPanel` (the outlined danger panel AnyTale uses
 * for form-wide errors) so every panel, form and column view reports a
 * failure the same way. The wrapper adds `role="alert"` so screen readers
 * announce it, and accepts either a message string or an `Error`.
 *
 * Renders nothing when there is no error, so callers can drop it in
 * unconditionally. Inside a form, put it directly above the action buttons.
 *
 * @module app-ui/error-panel
 */
import { html } from 'htm/preact'
import { FormStatusPanel } from '../custom-ui/msg/form-status-panel.mjs'

/**
 * The text to show for an error value.
 * @param {string|Error|{message?: string}|null|undefined} error
 * @returns {string} Empty when there is nothing to show.
 */
export function errorText(error) {
  if (!error) return ''
  if (typeof error === 'string') return error
  return error.message || String(error)
}

/**
 * ErrorPanel - One error message in the shared outlined danger panel.
 *
 * @param {Object} props
 * @param {string|Error|null} [props.error] - What went wrong. Nothing renders when empty.
 * @returns {preact.VNode|null}
 *
 * @example
 * <ErrorPanel error=${error} />
 */
export function ErrorPanel({ error, ...rest }) {
  const text = errorText(error)
  if (!text) return null
  return html`<div role="alert" ...${rest}>
    <${FormStatusPanel} messages=${[text]} />
  </div>`
}
