// Edit details of a document, in a modal: its Document type (front matter,
// written through the document session and saved at once, so the file
// browser regroups it), and Delete, which removes the file after a
// confirmation. The text is kept in the document's history before it goes.
// Renaming lives in the whole-document edit form (`renameDocument`).
import { html } from 'htm/preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Button } from '../../custom-ui/io/button.mjs'
import { AutocompleteInput } from '../../custom-ui/io/autocomplete-input.mjs'
import { showDialog } from '../../custom-ui/overlays/dialog.mjs'
import {
  Caption,
  HorizontalLayout,
  VerticalLayout,
} from '../../custom-ui/themed-base.mjs'
import { setFrontMatterField } from '../../shared/front-matter.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { knownTypes } from '../workspace/document-types.mjs'
import { useStore } from '../workspace/store.mjs'
import { isFavorite, toggleFavorite } from '../workspace/favorites.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { documentSessionFor } from './document-session.mjs'

async function failure(res) {
  try {
    const body = await res.json()
    if (body?.error) return new Error(body.error)
  } catch {
    // Keep the status line.
  }
  return new Error(`${res.status} ${res.statusText}`)
}

/**
 * Renames a document: its title (first `# ` heading) becomes `title`, and
 * every column showing it takes the new title. The file keeps its path, so
 * links to it still work.
 *
 * @param {object} state - Workspace state
 * @param {string} path
 * @param {string} title
 */
export async function renameDocument(state, path, title) {
  await documentSessionFor(state).rename(path, title)
  state.retitleDocument(path, state.documentTitle(path))
}

/**
 * Sets a document's type: its front matter `type`, or none for an empty
 * type. Saves at once, so the file browser regroups it.
 *
 * @param {object} state - Workspace state
 * @param {string} path
 * @param {string} type - Lower-case type, or '' for none
 */
export async function setDocumentType(state, path, type) {
  const session = documentSessionFor(state)
  const text = await session.load(path)
  session.update(path, setFrontMatterField(text ?? '', 'type', type || null))
  await session.save(path)
}

/**
 * Deletes a document on the server, then closes it everywhere, drops it from
 * the document list and from the session's favorites.
 *
 * @param {object} state - Workspace state
 * @param {string} path
 */
export async function deleteDocument(state, path) {
  const res = await fetch(
    `/api/campaign/documents?path=${encodeURIComponent(path)}`,
    { method: 'DELETE' },
  )
  if (!res.ok) throw await failure(res)
  documentSessionFor(state).forget(path)
  state.removeDocument(path)
  if (isFavorite(state, path)) await toggleFavorite(state, path)
}

/**
 * The Document type field: a free-text field suggesting the known types.
 * The type is written on Enter, or when the field loses focus.
 *
 * @param {{ id: string, current: string, documents: object[],
 *   onCommit: (type: string) => void }} props
 */
function DocumentTypeField({ id, current, documents, onCommit }) {
  const [value, setValueState] = useState(current)
  const latest = useRef(current)
  const setValue = (next) => {
    latest.current = next
    setValueState(next)
  }
  useEffect(() => setValue(current), [current])
  const commit = () => {
    const next = latest.current.trim().toLowerCase()
    if (next !== current) onCommit(next)
  }
  return html`<div
    onKeyDown=${(event) => {
      if (event.key === 'Enter') commit()
    }}
    onFocusOut=${(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) commit()
    }}
  >
    <${AutocompleteInput}
      id=${id}
      label="Document type"
      size="small"
      widthScale="normal"
      placeholder="No type"
      suggestions=${knownTypes(documents)}
      showSearch=${false}
      value=${value}
      onValueChange=${setValue}
    />
  </div>`
}

/**
 * @param {{ path: string, state?: object, close: () => void }} props
 */
export function DocumentDetailsModal({ path, state = workspace, close }) {
  const documents = useStore(state.documents)
  const current = documents.find((doc) => doc.path === path)?.type ?? ''
  const [status, setStatus] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const changeType = async (type) => {
    setStatus({ text: 'Saving…' })
    try {
      await setDocumentType(state, path, type)
      setStatus({ text: 'Saved.' })
    } catch (error) {
      setStatus({ error: error.message })
    }
  }

  const remove = async () => {
    const title = state.documentTitle(path)
    const choice = await showDialog(
      `Delete ${title}? The file is removed from the campaign; its text is kept in the document's history.`,
      'Delete document',
      ['Delete', 'Cancel'],
    )
    if (choice !== 'Delete') return
    setDeleting(true)
    try {
      await deleteDocument(state, path)
      close()
    } catch (error) {
      setStatus({ error: error.message })
      setDeleting(false)
    }
  }

  return html`<${VerticalLayout} gap="medium" data-document-details=${path}>
    <${DocumentTypeField}
      id=${`document-details-type-${path}`}
      current=${current}
      documents=${documents}
      onCommit=${changeType}
    />
    ${status?.text && html`<${Caption} role="status">${status.text}<//>`}
    <${ErrorPanel} error=${status?.error} />
    <${HorizontalLayout} gap="small" justifyContent="flex-end">
      <${Button}
        type="button"
        size="small"
        icon="trash"
        color="danger"
        loading=${deleting}
        onClick=${remove}
        >Delete<//
      >
    <//>
  <//>`
}
