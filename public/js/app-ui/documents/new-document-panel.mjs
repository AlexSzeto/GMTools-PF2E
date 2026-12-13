// The New document panel: a title and an optional folder.
import { html } from 'htm/preact'
import { useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { workspace } from '../workspace/workspace-state.mjs'

/**
 * Creates a campaign document.
 *
 * @param {{ title: string, folder?: string }} input
 * @returns {Promise<{ path: string, label: string }>}
 */
export async function createCampaignDocument({ title, folder = '' }) {
  const res = await fetch('/api/campaign/documents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, folder }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error ?? res.statusText)
  return body
}

/** Adds a document to the file browser list, keeping it sorted by label. */
export function addDocument(state, doc) {
  const rest = state.documents.value.filter((d) => d.path !== doc.path)
  state.documents.value = [...rest, doc].sort((a, b) =>
    a.label.localeCompare(b.label),
  )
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
 * @param {{ state?: object, close: () => void, folder?: string }} props
 */
export function NewDocumentPanel({
  state = workspace,
  close,
  folder: start = '',
}) {
  const [title, setTitle] = useState('')
  const [folder, setFolder] = useState(start)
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
        folder: folder.trim(),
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
      <${Input}
        label="Folder (optional)"
        id="new-document-folder"
        widthScale="full"
        placeholder="npcs"
        value=${folder}
        onInput=${(e) => setFolder(e.target.value)}
      />
      ${error && html`<${Caption} role="alert">${error}<//>`}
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
