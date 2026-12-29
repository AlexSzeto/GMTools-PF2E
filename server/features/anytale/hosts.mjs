/**
 * A quick switch between the computers that run AnyTale (for example Ultron
 * and Vision). Image generation and the AnyTale language model both go
 * through the clients this returns, so one choice moves both.
 *
 * Set up in `server/config.json`:
 *
 *   "anytale": {
 *     "host": "Ultron",
 *     "hosts": { "Ultron": "http://192.168.0.69:3000", "Vision": "http://192.168.0.68:3000" }
 *   }
 *
 * With no `hosts`, the `imageGeneration.url` and `textGeneration.url` settings
 * are used as they are and there is nothing to switch.
 *
 * The language model (`textGeneration.model`) is chosen from the list the
 * current host serves, and the choice is written back the same way.
 */
import fs from 'fs'
import { CONFIG_PATH } from '../../core/paths.mjs'
import { createAnyTaleClient } from '../image-generation/anytale-client.mjs'
import { createAnyTaleLlmClient } from '../llm/anytale.mjs'

/** A switch request the server refuses (HTTP status in `status`). */
export class AnyTaleHostError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.name = 'AnyTaleHostError'
    this.status = status
  }
}

/**
 * Writes the chosen host into config.json, keeping everything else in the
 * file as it is. Written to a temporary file first so a crash can't leave
 * half a file.
 */
export function saveHostChoice(name, configPath = CONFIG_PATH) {
  const raw = JSON.parse(fs.readFileSync(configPath, 'utf8'))
  raw.anytale = { ...(raw.anytale ?? {}), host: name }
  const temp = `${configPath}.tmp`
  fs.writeFileSync(temp, JSON.stringify(raw, null, 2) + '\n')
  fs.renameSync(temp, configPath)
}

/**
 * Writes the chosen language model into config.json as
 * `textGeneration.model`, keeping everything else in the file as it is.
 */
export function saveTextModelChoice(model, configPath = CONFIG_PATH) {
  const raw = JSON.parse(fs.readFileSync(configPath, 'utf8'))
  raw.textGeneration = { ...(raw.textGeneration ?? {}), model }
  const temp = `${configPath}.tmp`
  fs.writeFileSync(temp, JSON.stringify(raw, null, 2) + '\n')
  fs.renameSync(temp, configPath)
}

/**
 * @param {{
 *   anytale?: { host?: string, hosts?: Record<string, string> },
 *   imageGeneration?: object,
 *   textGeneration?: object,
 *   save?: (name: string) => void,
 *   saveTextModel?: (model: string) => void,
 *   makeImageClient?: typeof createAnyTaleClient,
 *   makeTextClient?: typeof createAnyTaleLlmClient,
 * }} options
 */
export function createAnyTaleHosts({
  anytale = {},
  imageGeneration = {},
  textGeneration = {},
  save = saveHostChoice,
  saveTextModel = saveTextModelChoice,
  makeImageClient = createAnyTaleClient,
  makeTextClient = createAnyTaleLlmClient,
} = {}) {
  const hosts = Object.entries(anytale.hosts ?? {}).filter(
    ([name, url]) => name && typeof url === 'string' && url,
  )
  const names = hosts.map(([name]) => name)
  let current = names.includes(anytale.host) ? anytale.host : (names[0] ?? '')
  const listeners = new Set()
  let textModel = textGeneration.model

  const makeText = (url) =>
    makeTextClient({
      ...textGeneration,
      ...(textModel ? { model: textModel } : {}),
      ...(url ? { url } : {}),
    })

  /** Clients per host name, made on first use. '' is the plain config. */
  const made = new Map()
  function clientsFor(name) {
    if (!made.has(name)) {
      const url = hosts.find(([n]) => n === name)?.[1]
      made.set(name, {
        image: makeImageClient(
          url ? { ...imageGeneration, url } : imageGeneration,
        ),
        text: makeText(url),
      })
    }
    return made.get(name)
  }
  const active = () => clientsFor(current)

  const image = {
    get base() {
      return active().image.base
    },
    listWorkflows: (...args) => active().image.listWorkflows(...args),
    startGeneration: (...args) => active().image.startGeneration(...args),
    followTask: (...args) => active().image.followTask(...args),
    cancel: (...args) => active().image.cancel(...args),
    download: (...args) => active().image.download(...args),
  }

  const text = {
    generate: (...args) => active().text.generate(...args),
    get url() {
      return active().text.url
    },
    get model() {
      return active().text.model
    },
  }

  /** The hosts to choose from and the one in use. */
  function list() {
    return {
      current,
      hosts: hosts.map(([name, url]) => ({ name, url })),
    }
  }

  /**
   * Switches to another host, saves the choice and tells the listeners.
   * @param {string} name
   */
  function use(name) {
    if (!names.includes(name)) {
      throw new AnyTaleHostError(`No AnyTale host is called "${name}"`, 404)
    }
    if (name === current) return list()
    current = name
    save(name)
    for (const listener of listeners) listener(name)
    return list()
  }

  /**
   * The current host's language models and the one in use. Throws
   * `LlmUnavailableError` when the host does not answer.
   * @returns {Promise<{ host: string, url: string, model: string, models: string[] }>}
   */
  async function textModels() {
    const client = active().text
    const models = await client.listModels()
    return {
      host: current,
      url: client.url,
      model: textModel || client.model,
      models,
    }
  }

  /**
   * Uses another language model the current host lists, saves the choice and
   * tells the listeners.
   * @param {string} model
   */
  async function useTextModel(model) {
    const listed = await textModels()
    if (!listed.models.includes(model)) {
      throw new AnyTaleHostError(
        `${current || 'AnyTale'} has no language model called "${model}"`,
      )
    }
    if (model !== textModel) {
      textModel = model
      for (const [name, clients] of made) {
        const url = hosts.find(([n]) => n === name)?.[1]
        clients.text = makeText(url)
      }
      saveTextModel(model)
      for (const listener of listeners) listener(current)
    }
    return { ...listed, model }
  }

  /**
   * Calls `listener(name)` after a host switch or a new language model.
   * Returns the unsubscribe.
   */
  function onChange(listener) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  return { image, text, list, use, textModels, useTextModel, onChange }
}
