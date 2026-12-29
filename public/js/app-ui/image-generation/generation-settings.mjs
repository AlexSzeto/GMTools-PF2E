// The Image generation section of Settings: which computer runs AnyTale
// (for images and names) and Reconnect. The Image Generation column listens
// to `anytaleReconnects` and asks AnyTale again whenever it changes.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { Button } from '../../custom-ui/io/button.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { createStore } from '../workspace/store.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import {
  chooseAnyTaleHost,
  fetchAnyTaleHosts,
  fetchGenerationStatus,
} from './generation-api.mjs'

/** Counts reconnects asked for in Settings. */
export const anytaleReconnects = createStore(0)

/** Asks every Image Generation column to ask AnyTale again. */
export function requestAnyTaleReconnect() {
  anytaleReconnects.value += 1
}

/** The words for AnyTale not answering, shared with the column. */
export function unreachableText(status) {
  return `AnyTale isn't reachable${status?.url ? ` at ${status.url}` : ''}, so images can't be generated right now. Everything else works as usual.${status?.message ? ` (${status.message})` : ''}`
}

export function ImageGenerationSettings() {
  const [hosts, setHosts] = useState(null)
  const [status, setStatus] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const check = async () => {
    setStatus(null)
    try {
      setStatus(await fetchGenerationStatus())
    } catch (err) {
      setStatus({ reachable: false, message: err.message })
    }
  }

  useEffect(() => {
    fetchAnyTaleHosts()
      .then(setHosts)
      .catch(() => setHosts(null))
    check()
  }, [])

  const reconnect = async () => {
    setBusy(true)
    setError(null)
    await check()
    requestAnyTaleReconnect()
    setBusy(false)
  }

  const switchHost = async (name) => {
    if (!hosts || name === hosts.current) return
    setBusy(true)
    setError(null)
    try {
      setHosts(await chooseAnyTaleHost(name))
      await check()
      requestAnyTaleReconnect()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return html`<div data-image-generation-settings>
    <${HorizontalLayout} gap="small" alignItems="flex-end">
      ${
        hosts?.hosts?.length > 0 &&
        html`<${Select}
          id="settings-anytale-host"
          label="AnyTale host (images and names)"
          size="small"
          widthScale="wide"
          disabled=${busy}
          options=${hosts.hosts.map((h) => ({
            label: `${h.name} (${h.url})`,
            value: h.name,
          }))}
          value=${hosts.current}
          onChange=${(e) => switchHost(e.target.value)}
        />`
      }
      <${Button}
        type="button"
        size="small"
        color="secondary"
        icon="refresh"
        loading=${busy}
        onClick=${reconnect}
        tooltip="ask AnyTale again for its workflows"
        >Reconnect<//
      >
    <//>
    ${status === null && html`<${Caption}>Asking AnyTale…<//>`}
    ${
      status?.reachable &&
      html`<${Caption} data-anytale-status
        >AnyTale answers at ${status.url}.<//
      >`
    }
    ${
      status &&
      !status.reachable &&
      html`<${ErrorPanel} error=${unreachableText(status)} />`
    }
    <${ErrorPanel} error=${error} />
  </div>`
}
