// Edit details of a document, in a modal: its Name, which renames it (sets
// its `# ` title through the document session, so open columns keep their
// text), and Delete, which removes the file after a confirmation. The text
// is kept in the document's history before it goes.
import { html } from 'htm/preact'
import { useRef, useState } from 'preact/hooks'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { showDialog } from '../../custom-ui/overlays/dialog.mjs'
import {
  Caption,
  HorizontalLayout,
  VerticalLayout,
} from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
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
 * @param {{ path: string, state?: object, close: () => void }} props
 */
export function DocumentDetailsModal({ path, state = workspace, close }) {
  const [name, setNameState] = useState(() => state.documentTitle(path))
  const latest = useRef(name)
  const saved = useRef(name)
  const [status, setStatus] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const setName = (next) => {
    latest.current = next
    setNameState(next)
  }

  const commit = async () => {
    const title = latest.current.trim()
    if (!title) return setStatus({ error: 'A name is needed.' })
    if (title === saved.current) return
    saved.current = title
    setStatus({ text: 'Saving…' })
    try {
      await renameDocument(state, path, title)
      setStatus({ text: 'Saved.' })
    } catch (error) {
      saved.current = null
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
    <${Input}
      label="Name"
      id="document-details-name"
      widthScale="full"
      size="small"
      value=${name}
      autoFocus
      onInput=${(e) => setName(e.target.value)}
      onFocusOut=${commit}
      onKeyDown=${(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          commit()
        }
      }}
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
