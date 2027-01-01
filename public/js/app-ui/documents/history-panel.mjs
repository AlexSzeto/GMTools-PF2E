// The History modal of a document: the versions DM Tools kept of it, the
// text of the one chosen, and Restore. `VersionHistory` is the same list for
// any kind of record (battle maps use it too). A restore keeps the text it replaces,
// so it can be undone straight away.
import { html } from 'htm/preact'
import { MODAL_ACTIONS_STYLE } from '../modal-actions.mjs'
import { useCallback, useEffect, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { formatFileSize } from '../../custom-ui/util.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { ResultItem, ResultList } from '../result-list.mjs'
import { documentSessionFor } from './document-session.mjs'

/** How each reason for keeping a version reads in the list. */
export const HISTORY_REASON_TEXT = {
  earlier: 'Earlier version',
  'before-overwrite': 'Before an overwrite',
  'before-restore': 'Before a restore',
  'before-delete': 'Before a delete',
}

async function getOk(url, as) {
  const res = await fetch(url, { cache: 'no-store' })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error ?? `${res.status} ${res.statusText}`)
  }
  return as === 'text' ? res.text() : res.json()
}

/** A version's detail line: reason · characters · size. */
export function historyDetail(entry) {
  return [
    HISTORY_REASON_TEXT[entry.reason] ?? entry.reason,
    typeof entry.chars === 'number' ? `${entry.chars}ch` : null,
    formatFileSize(entry.size),
  ]
    .filter(Boolean)
    .join(' · ')
}

/** A document's kept versions, newest first. */
export function fetchDocumentHistory(path) {
  return getOk(
    `/api/campaign/documents/history?path=${encodeURIComponent(path)}`,
  )
}

/** The text of one kept version. */
export function fetchHistoryVersion(path, id) {
  return getOk(
    `/api/campaign/documents/history/content?path=${encodeURIComponent(
      path,
    )}&id=${encodeURIComponent(id)}`,
    'text',
  )
}

function panelClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    p {
      margin: 0;
    }
  `
}

function previewClass(theme) {
  return css`
    max-height: 40vh;
    overflow: auto;
    margin: 0;
    padding: ${theme.spacing.medium.padding};
    white-space: pre-wrap;
    word-break: break-word;
    font-family: ${theme.monotype.fontFamily};
    font-size: ${theme.monotype.fontSize.medium};
    color: ${theme.colors.text.primary};
    background: ${theme.colors.background.secondary};
    border: 1px solid ${theme.colors.border.secondary};
    border-radius: ${theme.border.radius.small};
  `
}

function actionsClass(theme) {
  return css`
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: ${theme.spacing.small.gap};
  `
}

const when = (iso) => new Date(iso).toLocaleString()

/**
 * Opens the History modal of the document a column shows.
 *
 * @param {object} registry - The panel registry
 * @param {{ target: { path: string }, title: string }} column
 */
export function openHistory(registry, column) {
  return registry.openPanel(
    'document-history',
    { path: column.target.path, title: `History of ${column.title}` },
    { key: column.target.path },
  )
}

/**
 * The kept versions of any kind of record: the list, the chosen one's
 * preview, Restore This Version, and Undo Restore straight after.
 *
 * @param {{ kind?: string, load: () => Promise<object[]>, loadPreview: (entry: object) => Promise<*>, renderPreview?: (preview: *, entry: object) => *, restore: (id: string) => Promise<{ undo: string }>, detail?: (entry: object) => string }} props
 *   `kind` names the record in the text (`document`, `map`); `loadPreview`
 *   fetches what `renderPreview` draws (by default text in a scrolling box)
 */
export function VersionHistory({
  kind = 'document',
  load,
  loadPreview,
  renderPreview,
  restore: restoreVersion,
  detail = historyDetail,
  ...rest
}) {
  const [entries, setEntries] = useState(null)
  const [chosen, setChosen] = useState(null)
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const [restored, setRestored] = useState(null) // { entry, undo }
  const [error, setError] = useState(null)
  const theme = currentTheme.value

  const reload = () =>
    load()
      .then(setEntries)
      .catch((err) => setError(`Could not read the history: ${err.message}`))

  useEffect(() => {
    reload()
  }, [load])

  useEffect(() => {
    if (!chosen) return
    let live = true
    setPreview(null)
    loadPreview(chosen)
      .then((value) => live && setPreview(value))
      .catch((err) => live && setError(err.message))
    return () => {
      live = false
    }
  }, [chosen?.id])

  const restore = async (entry, { undoing = false } = {}) => {
    setBusy(true)
    setError(null)
    try {
      const { undo } = await restoreVersion(entry.id)
      setRestored(undoing ? null : { entry, undo })
      setChosen(null)
      await reload()
    } catch (err) {
      setError(`Could not restore: ${err.message}`)
    } finally {
      setBusy(false)
    }
  }

  const label = chosen && `Version from ${when(chosen.savedAt)}`
  const shown = !chosen
    ? null
    : renderPreview
      ? renderPreview(preview, chosen)
      : html`<pre
          class=${previewClass(theme)}
          aria-label=${label}
          data-history-preview
        >
${preview ?? 'Loading…'}</pre>`

  return html`<div class=${panelClass(theme)} data-version-history ...${rest}>
    <${Caption}>
      DM Tools keeps a version of this ${kind} when you save it after an hour
      away, and before an overwrite or a restore. The newest 10 are kept.
    <//>
    ${
      restored &&
      html`<div class=${actionsClass(theme)} data-history-restored>
        <p style=${{ flex: 1 }}>
          Restored the version from ${when(restored.entry.savedAt)}.
        </p>
        <${Button}
          size="small"
          icon="undo"
          color="secondary"
          disabled=${busy}
          onClick=${() => restore({ id: restored.undo }, { undoing: true })}
          >Undo Restore<//
        >
      </div>`
    }
    ${entries === null && !error && html`<${Caption}>Loading…<//>`}
    ${
      entries?.length === 0 &&
      html`<p>No earlier versions of this ${kind} have been kept yet.</p>`
    }
    ${
      entries?.length > 0 &&
      html`<${ResultList} label="Kept versions">
        ${entries.map(
          (entry) =>
            html`<${ResultItem}
              key=${entry.id}
              aria-pressed=${chosen?.id === entry.id}
              detail=${detail(entry)}
              onClick=${() => setChosen(entry)}
              >${when(entry.savedAt)}<//
            >`,
        )}
      <//>`
    }
    ${
      chosen &&
      html`${shown}
        <div
          class=${actionsClass(theme)}
          style=${MODAL_ACTIONS_STYLE}
          data-modal-actions
        >
          <${Button}
            size="small"
            icon="undo"
            color="primary"
            disabled=${busy || preview === null}
            loading=${busy}
            onClick=${() => restore(chosen)}
            >Restore This Version<//
          >
        </div>`
    }
    <${ErrorPanel} error=${error} />
  </div>`
}

/**
 * @param {{ path: string, state: object }} props
 */
export function HistoryPanel({ path, state }) {
  const session = documentSessionFor(state)
  const load = useCallback(() => fetchDocumentHistory(path), [path])
  return html`<${VersionHistory}
    kind="document"
    load=${load}
    loadPreview=${(entry) => fetchHistoryVersion(path, entry.id)}
    restore=${(id) => session.restore(path, id)}
    data-document-history
  />`
}
