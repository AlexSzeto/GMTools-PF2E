// The New document modal: a title and an optional type. Documents have no
// folder: session favorites and types organise them.
import { html } from 'htm/preact'
import { MODAL_ACTIONS_STYLE } from '../modal-actions.mjs'
import { useState } from 'preact/hooks'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { AutocompleteInput } from '../../custom-ui/io/autocomplete-input.mjs'
import {
  HorizontalLayout,
  VerticalLayout,
} from '../../custom-ui/themed-base.mjs'
import { knownTypes } from '../workspace/document-types.mjs'
import { useStore } from '../workspace/store.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { ErrorPanel } from '../error-panel.mjs'

/**
 * Creates a campaign document.
 *
 * @param {{ title: string, type?: string }} input
 * @returns {Promise<{ path: string, label: string, type: string|null, aliases: string[] }>}
 */
export async function createCampaignDocument({ title, type = '' }) {
  const res = await fetch('/api/campaign/documents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(type ? { title, type } : { title }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error ?? res.statusText)
  return body
}

/** Adds a new document to the file browser list, last in its type, as the server orders it. */
export function addDocument(state, doc) {
  state.upsertDocument(doc)
}

/**
 * Modal content. Creating the document opens it in the document column.
 * Closing the modal is the way to cancel.
 *
 * @param {{ state?: object, close: () => void, type?: string }} props
 */
export function NewDocumentPanel({
  state = workspace,
  close,
  type: startType = '',
}) {
  const [title, setTitle] = useState('')
  const [type, setType] = useState(startType)
  const documents = useStore(state.documents)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event) => {
    event?.preventDefault()
    if (!title.trim() || busy) return
    setBusy(true)
    setError(null)
    try {
      const doc = await createCampaignDocument({
        title: title.trim(),
        type: type.trim().toLowerCase(),
      })
      addDocument(state, doc)
      state.openColumn(
        { kind: 'document', path: doc.path },
        { title: doc.label, placement: 'document' },
      )
      state.notify(`Created ${doc.label}`, { level: 'success' })
      close()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return html`
    <form onSubmit=${submit} data-new-document>
      <${VerticalLayout} gap="small">
        <${Input}
          label="Title"
          id="new-document-title"
          size="small"
          widthScale="full"
          value=${title}
          autoFocus
          onInput=${(e) => setTitle(e.target.value)}
        />
        <${AutocompleteInput}
          label="Type (optional)"
          id="new-document-type"
          size="small"
          widthScale="full"
          placeholder="character"
          suggestions=${knownTypes(documents)}
          showSearch=${false}
          value=${type}
          onValueChange=${setType}
        />
        <${ErrorPanel} error=${error} />
        <${HorizontalLayout}
          gap="small"
          justifyContent="flex-end"
          style=${MODAL_ACTIONS_STYLE}
          data-modal-actions
        >
          <${Button}
            type="submit"
            size="small"
            icon="file-plus"
            disabled=${!title.trim() || busy}
            loading=${busy}
            >Create<//
          >
        <//>
      <//>
    </form>
  `
}
