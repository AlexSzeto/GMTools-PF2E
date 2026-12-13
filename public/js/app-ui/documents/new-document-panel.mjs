// The New document panel: a title, an optional folder and an optional type.
import { html } from 'htm/preact'
import { useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { typeOptions } from '../workspace/document-types.mjs'
import { workspace } from '../workspace/workspace-state.mjs'

/**
 * Creates a campaign document.
 *
 * @param {{ title: string, folder?: string, type?: string }} input
 * @returns {Promise<{ path: string, label: string, type: string|null, aliases: string[] }>}
 */
export async function createCampaignDocument({
  title,
  folder = '',
  type = '',
}) {
  const res = await fetch('/api/campaign/documents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(type ? { title, folder, type } : { title, folder }),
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
 * @param {{ state?: object, close: () => void, folder?: string, type?: string }} props
 */
export function NewDocumentPanel({
  state = workspace,
  close,
  folder: start = '',
  type: startType = '',
}) {
  const [title, setTitle] = useState('')
  const [folder, setFolder] = useState(start)
  const [type, setType] = useState(startType)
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
        type,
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
      <${Select}
        label="Type (optional)"
        id="new-document-type"
        widthScale="full"
        options=${typeOptions(startType || null)}
        value=${type}
        onChange=${(e) => setType(e.target.value)}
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
