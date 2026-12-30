// The Image generation section of Settings: which computer runs AnyTale
// (for images and names), the language model names are written by (from the
// list that computer serves) and Reconnect. The Image Generation column
// listens to `anytaleReconnects` and asks AnyTale again whenever it changes.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { Button } from '../../custom-ui/io/button.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import {
  Caption,
  HorizontalLayout,
  VerticalLayout,
} from '../../custom-ui/themed-base.mjs'
import { createStore } from '../workspace/store.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import {
  chooseAnyTaleHost,
  chooseTextModel,
  fetchAnyTaleHosts,
  fetchGenerationStatus,
  fetchTextModels,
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

/**
 * The options of the text model select: the host's models, and the one in
 * use marked when the host does not have it.
 * @param {{ host: string, model: string, models: string[] }} text
 */
export function textModelOptions(text) {
  const options = text.models.map((m) => ({ label: m, value: m }))
  if (text.model && !text.models.includes(text.model)) {
    options.unshift({
      label: `${text.model} (not on ${text.host})`,
      value: text.model,
    })
  }
  return options
}

/** What the caption under the text model select says, if anything. */
function textModelNote(text) {
  if (!text) return 'Asking AnyTale for its language models…'
  if (!text.reachable) {
    return `${text.host || 'AnyTale'} didn't list its language models, so names come from the local model.${text.message ? ` (${text.message})` : ''}`
  }
  if (!text.enabled) {
    return 'Names come from the local model: textGeneration is off in config.json.'
  }
  if (text.model && !text.models.includes(text.model)) {
    return `${text.host} doesn't have ${text.model}, so names come from the local model until you pick one it has.`
  }
  return null
}

export function ImageGenerationSettings() {
  const [hosts, setHosts] = useState(null)
  const [status, setStatus] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [text, setText] = useState(null)

  const loadTextModels = async () => {
    setText(null)
    try {
      setText(await fetchTextModels())
    } catch (err) {
      setText({
        host: '',
        model: '',
        models: [],
        reachable: false,
        message: err.message,
      })
    }
  }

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
    loadTextModels()
  }, [])

  const reconnect = async () => {
    setBusy(true)
    setError(null)
    await Promise.all([check(), loadTextModels()])
    requestAnyTaleReconnect()
    setBusy(false)
  }

  const switchTextModel = async (model) => {
    if (!text || model === text.model) return
    setBusy(true)
    setError(null)
    try {
      setText(await chooseTextModel(model))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const switchHost = async (name) => {
    if (!hosts || name === hosts.current) return
    setBusy(true)
    setError(null)
    try {
      setHosts(await chooseAnyTaleHost(name))
      await Promise.all([check(), loadTextModels()])
      requestAnyTaleReconnect()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return html`<${VerticalLayout} gap="small" data-image-generation-settings>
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
    ${
      text?.reachable &&
      html`<${Select}
        id="settings-text-model"
        label="Text generation model (names)"
        size="small"
        widthScale="wide"
        disabled=${busy}
        options=${textModelOptions(text)}
        value=${text.model}
        onChange=${(e) => switchTextModel(e.target.value)}
      />`
    }
    ${
      textModelNote(text) &&
      html`<${Caption} data-text-model-note>${textModelNote(text)}<//>`
    }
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
  <//>`
}
