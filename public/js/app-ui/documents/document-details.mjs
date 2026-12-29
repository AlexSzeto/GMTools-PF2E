// Edit details of a document, in a modal: its Name (its `# ` title), its
// Document type (front matter), both written through the document session
// and saved at once, and Delete, which removes the file after a
// confirmation. The text is kept in the document's history before it goes.
// The Name and Document type fields are also the whole-document edit form's.
import { html } from 'htm/preact'
import { MODAL_ACTIONS_STYLE } from '../modal-actions.mjs'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Button } from '../../custom-ui/io/button.mjs'
import { AutocompleteInput } from '../../custom-ui/io/autocomplete-input.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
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
 * Asks whether to delete a document, and deletes it on Delete. Edit Details
 * and the sidebar's Delete both ask this way.
 *
 * @param {object} state - Workspace state
 * @param {string} path
 * @returns {Promise<boolean>} Whether it was deleted; a failed delete rejects
 */
export async function confirmDeleteDocument(state, path) {
  const title = state.documentTitle(path)
  const choice = await showDialog(
    `Delete ${title}? The file is removed from the campaign; its text is kept in the document's history.`,
    'Delete Document',
    ['Delete', 'Cancel'],
  )
  if (choice !== 'Delete') return false
  await deleteDocument(state, path)
  return true
}

/**
 * The Document type field: a free-text field suggesting the known types.
 * The type is written on Enter, or when the field loses focus.
 *
 * @param {{ id: string, current: string, documents: object[],
 *   onCommit: (type: string) => void }} props
 */
export function DocumentTypeField({ id, current, documents, onCommit }) {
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
      placeholder="no type"
      suggestions=${knownTypes(documents)}
      showSearch=${false}
      value=${value}
      onValueChange=${setValue}
    />
  </div>`
}

/**
 * The Name field: the document's title (its first `# ` heading). The
 * name is written on Enter, or when the field loses focus; an empty name is
 * refused.
 *
 * @param {{ id: string, current: string, onCommit: (name: string) => Promise<void> }} props
 */
export function DocumentNameField({ id, current, onCommit }) {
  const [value, setValueState] = useState(current)
  const [error, setError] = useState(null)
  const latest = useRef(current)
  const setValue = (next) => {
    latest.current = next
    setValueState(next)
  }
  useEffect(() => setValue(current), [current])
  const commit = async () => {
    const next = latest.current.trim()
    if (!next) return setError('A name is needed.')
    setError(null)
    if (next === current) return
    try {
      await onCommit(next)
    } catch (err) {
      setError(err.message)
    }
  }
  return html`<${VerticalLayout} gap="small">
    <${Input}
      id=${id}
      label="Name"
      size="small"
      widthScale="wide"
      value=${value}
      onInput=${(event) => setValue(event.target.value)}
      onFocusOut=${commit}
      onKeyDown=${(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          commit()
        }
      }}
    />
    <${ErrorPanel} error=${error} />
  <//>`
}

/** A document's type from the document list, or '' for none. */
export function documentType(documents, path) {
  return documents.find((doc) => doc.path === path)?.type ?? ''
}

/**
 * @param {{ path: string, state?: object, close: () => void }} props
 */
export function DocumentDetailsModal({ path, state = workspace, close }) {
  const documents = useStore(state.documents)
  const [status, setStatus] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const rename = async (name) => {
    setStatus({ text: 'Saving…' })
    try {
      await renameDocument(state, path, name)
      setStatus({ text: 'Saved.' })
    } catch (error) {
      setStatus(null)
      throw error
    }
  }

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
    setDeleting(true)
    try {
      if (await confirmDeleteDocument(state, path)) close()
      else setDeleting(false)
    } catch (error) {
      setStatus({ error: error.message })
      setDeleting(false)
    }
  }

  return html`<${VerticalLayout} gap="medium" data-document-details=${path}>
    <${DocumentNameField}
      id=${`document-details-name-${path}`}
      current=${state.documentTitle(path)}
      onCommit=${rename}
    />
    <${DocumentTypeField}
      id=${`document-details-type-${path}`}
      current=${documentType(documents, path)}
      documents=${documents}
      onCommit=${changeType}
    />
    ${status?.text && html`<${Caption} role="status">${status.text}<//>`}
    <${ErrorPanel} error=${status?.error} />
    <${HorizontalLayout}
      gap="small"
      justifyContent="flex-end"
      style=${MODAL_ACTIONS_STYLE}
      data-modal-actions
    >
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
