// The Backups section of Settings: where the nightly restic backups go and
// how the last run went. Restoring is done on the command line
// (docs/backups.md), so this section only reports.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { Caption, VerticalLayout } from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'

/** Fetches `{ path, last }` from the server. */
export async function fetchBackupStatus() {
  const res = await fetch('/api/backup/status')
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new Error(body?.error ?? res.statusText)
  return body
}

/** The words for one finished run. */
export function lastBackupText(last) {
  const when = new Date(last.finishedAt).toLocaleString()
  if (!last.ok) return `The last backup, at ${when}, failed: ${last.error}`
  const snapshot = last.snapshot
    ? ` (snapshot ${last.snapshot.slice(0, 8)})`
    : ''
  return `Last backup: ${when}${snapshot}.`
}

export function BackupSettings({ load = fetchBackupStatus }) {
  const [state, setState] = useState({ data: null, error: null })

  useEffect(() => {
    let live = true
    load()
      .then((data) => live && setState({ data, error: null }))
      .catch((error) => live && setState({ data: null, error }))
    return () => {
      live = false
    }
  }, [load])

  const { data, error } = state
  if (error) return html`<${ErrorPanel} error=${error} />`
  if (!data) return html`<${Caption}>Loading…<//>`
  const { path, last } = data
  return html`<${VerticalLayout} gap="small" data-backup-settings>
    <${Caption}>
      Campaigns, the rules library, GM data and the config are backed up every
      night to
      <code>${path}</code>.
    <//>
    ${!last && html`<${Caption} data-backup-last>No backup has run yet.<//>`}
    ${
      last?.ok && html`<${Caption} data-backup-last>${lastBackupText(last)}<//>`
    }
    ${last && !last.ok && html`<${ErrorPanel} error=${lastBackupText(last)} />`}
    <${Caption}> To restore, see <code>docs/backups.md</code>. <//>
  <//>`
}
