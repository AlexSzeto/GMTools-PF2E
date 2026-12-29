// The Pathbuilder import modal of the card editor: paste a Pathbuilder 2e
// JSON export and it becomes a card.
import { html } from 'htm/preact'
import { useState } from 'preact/hooks'
import { Button } from '../../custom-ui/io/button.mjs'
import { Textarea } from '../../custom-ui/io/textarea.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { pathbuilderToCard } from '../../shared/pathbuilder.mjs'
import { ErrorPanel } from '../error-panel.mjs'

/**
 * The Pathbuilder import modal: paste a Pathbuilder 2e JSON export.
 *
 * @param {{ onUse: (card: object) => void, onClose: () => void }} props
 */
export function PathbuilderImport({ onUse, onClose }) {
  const [text, setText] = useState('')
  const [error, setError] = useState(null)
  const run = () => {
    try {
      onUse(pathbuilderToCard(text))
    } catch (err) {
      setError(
        err instanceof SyntaxError
          ? 'That is not JSON. In Pathbuilder, use Menu, Export JSON, and paste all of it.'
          : err.message,
      )
    }
  }
  return html`<${Modal}
    isOpen=${true}
    onClose=${onClose}
    title="Import From Pathbuilder"
    size="medium"
    footer=${html`<${HorizontalLayout} gap="small" justifyContent="flex-end">
      <${Button} type="button" size="small" color="secondary" onClick=${onClose}
        >Cancel<//
      >
      <${Button}
        type="button"
        size="small"
        disabled=${!text.trim()}
        data-import
        onClick=${run}
        >Import<//
      >
    <//>`}
  >
    <div data-pathbuilder-import>
      <${Textarea}
        label="Pathbuilder 2e JSON"
        id="pathbuilder-json"
        size="small"
        rows=${10}
        value=${text}
        onInput=${(e) => setText(e.target.value)}
      />
      <${ErrorPanel} error=${error} />
    </div>
  <//>`
}
