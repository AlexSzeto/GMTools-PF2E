// The New document panel: a title and an optional type. Documents have no
// folder: session favorites and types organise them.
import { html } from 'htm/preact'
import { useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { AutocompleteInput } from '../../custom-ui/io/autocomplete-input.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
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

/** Adds a document to the file browser list, keeping it sorted by label. */
export function addDocument(state, doc) {
  state.upsertDocument(doc)
}

function formClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    min-width: 300px;
  `
}

/**
 * Panel content. Creating the document opens it in the document column.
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
    <form class=${formClass(currentTheme.value)} onSubmit=${submit}>
      <${Input}
        label="Title"
        id="new-document-title"
        widthScale="full"
        value=${title}
        autoFocus
        onInput=${(e) => setTitle(e.target.value)}
      />
      <${AutocompleteInput}
        label="Type (optional)"
        id="new-document-type"
        widthScale="full"
        placeholder="character"
        suggestions=${knownTypes(documents)}
        showSearch=${false}
        value=${type}
        onValueChange=${setType}
      />
      <${ErrorPanel} error=${error} />
      <div>
        <${Button}
          type="submit"
          icon="file-plus"
          disabled=${!title.trim() || busy}
          loading=${busy}
          >Create<//
        >
      </div>
    </form>
  `
}
