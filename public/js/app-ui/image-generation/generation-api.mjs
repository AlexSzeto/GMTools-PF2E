// Image generation on the client: AnyTale's reachability and workflows, the
// generations the server holds, and the server's event stream of them.
import { MUSIC_TYPES } from '../../shared/music-types.mjs'

/** The image subtypes the column offers, each with the orientation it wants. */
export const SUBTYPE_ORIENTATIONS = {
  portrait: 'portrait',
  location: 'landscape',
  item: 'portrait',
  map: 'landscape',
}

async function errorFrom(res, fallback) {
  try {
    const body = await res.json()
    if (body?.error) return new Error(body.error)
  } catch {
    // Not JSON: use the fallback.
  }
  return new Error(`${fallback} (${res.status})`)
}

async function send(url, { method = 'GET', body, fallback }) {
  const res = await fetch(url, {
    method,
    ...(body !== undefined
      ? {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {}),
  })
  if (!res.ok) throw await errorFrom(res, fallback)
  return res.status === 204 ? null : res.json()
}

/** @returns {Promise<{ reachable: boolean, url: string, message?: string }>} */
export function fetchGenerationStatus() {
  return send('/api/image-generation/status', {
    fallback: 'Could not ask whether AnyTale is reachable',
  })
}

/**
 * The computers that can run AnyTale and the one in use.
 * @returns {Promise<{ current: string, hosts: { name: string, url: string }[] }>}
 */
export function fetchAnyTaleHosts() {
  return send('/api/anytale/hosts', {
    fallback: 'Could not read the AnyTale hosts',
  })
}

/**
 * Sends image generation and AnyTale's language model to another computer.
 * @param {string} name
 */
export function chooseAnyTaleHost(name) {
  return send('/api/anytale/host', {
    method: 'PUT',
    body: { name },
    fallback: 'Could not switch the AnyTale host',
  })
}

/**
 * The language models the current AnyTale host serves and the one names are
 * written by. `reachable` is false (with `message`) when the host does not
 * answer.
 * @returns {Promise<{ host: string, url: string, model: string, models: string[], enabled: boolean, reachable: boolean, message?: string }>}
 */
export function fetchTextModels() {
  return send('/api/anytale/text-models', {
    fallback: "Could not read AnyTale's language models",
  })
}

/**
 * Writes names with another of the current host's language models.
 * @param {string} model
 */
export function chooseTextModel(model) {
  return send('/api/anytale/text-model', {
    method: 'PUT',
    body: { model },
    fallback: 'Could not choose the language model',
  })
}

/** @returns {Promise<object[]>} AnyTale's image workflows */
export function fetchWorkflows() {
  return send('/api/image-generation/workflows', {
    fallback: "Could not read AnyTale's workflows",
  })
}

/** @returns {Promise<object[]>} The generations the server holds, newest first */
export function fetchGenerations() {
  return send('/api/image-generation/jobs', {
    fallback: 'Could not read the generations',
  })
}

/**
 * Starts a generation.
 * @param {{ workflow: string, prompt: string, subtype?: string, inputs?: object,
 *   context?: object }} request
 * @returns {Promise<object>} The new generation
 */
export function startGeneration(request) {
  return send('/api/image-generation/jobs', {
    method: 'POST',
    body: request,
    fallback: 'Could not start the generation',
  })
}

/** Stops a generation that is still running. */
export function cancelGeneration(id) {
  return send(`/api/image-generation/jobs/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
    fallback: 'Could not cancel the generation',
  })
}

/** Removes a generation and its image. */
export function discardGeneration(id) {
  return send(`/api/image-generation/jobs/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    fallback: 'Could not discard the generation',
  })
}

/**
 * Keeps a generated image in the campaign's image library.
 * @param {string} id
 * @param {{ label?: string, subtype?: string, tags?: string[] }} details
 * @returns {Promise<{ image: object, context: object|null }>}
 */
export function keepGeneration(id, details) {
  return send(`/api/image-generation/jobs/${encodeURIComponent(id)}/keep`, {
    method: 'POST',
    body: details,
    fallback: 'Could not keep the result',
  })
}

/**
 * Follow the generations: `onJobs` gets the whole list on connect and after
 * every change. The browser reconnects by itself when the stream drops.
 *
 * @param {(jobs: object[]) => void} onJobs
 * @returns {() => void} Stops following
 */
export function watchGenerations(onJobs) {
  if (typeof EventSource === 'undefined') return () => {}
  const source = new EventSource('/api/image-generation/events')
  source.onmessage = (event) => {
    try {
      onJobs(JSON.parse(event.data))
    } catch {
      // A broken message: wait for the next one.
    }
  }
  return () => source.close()
}

/**
 * The workflow to use for a subtype: `current` when it suits the subtype (it
 * makes the right media and, for an image subtype with an orientation, has
 * that orientation), else the first workflow that does, else the first one
 * of the right media.
 *
 * @param {object[]} workflows - `[{ name, media, orientation }]`
 * @param {string} subtype
 * @param {string} current - The workflow chosen now
 * @returns {string} A workflow name (`current` when nothing suits better)
 */
export function workflowForSubtype(workflows, subtype, current) {
  const suitable = workflowsForSubtype(workflows, subtype)
  const chosen = suitable.find((w) => w.name === current)
  const wanted = SUBTYPE_ORIENTATIONS[subtype]
  if (chosen && (!wanted || chosen.orientation === wanted)) return current
  const fits = wanted && suitable.find((w) => w.orientation === wanted)
  return fits?.name ?? chosen?.name ?? suitable[0]?.name ?? current
}

/** The Type that makes a brew (an ambient loop) instead of music. */
export const BREW_SUBTYPE = 'brew'

/** Whether a Type makes audio: a music type, or Brew. */
export function isAudioSubtype(subtype) {
  return subtype === BREW_SUBTYPE || MUSIC_TYPES.includes(subtype)
}

/**
 * The workflows that suit a subtype: AnyTale's audio workflows for a music
 * type (Text to Music ones first) or for Brew (Text to Sound ones first),
 * then by name; its image workflows for anything else.
 *
 * @param {object[]} workflows - `[{ name, media, … }]`
 * @param {string} subtype
 * @returns {object[]}
 */
export function workflowsForSubtype(workflows, subtype) {
  if (!isAudioSubtype(subtype)) {
    return workflows.filter((w) => (w.media ?? 'image') === 'image')
  }
  const preferred =
    subtype === BREW_SUBTYPE ? /^text to sound\b/i : /^text to music\b/i
  const first = (w) => preferred.test(w.name)
  return workflows
    .filter((w) => w.media === 'audio')
    .sort((a, b) => first(b) - first(a) || a.name.localeCompare(b.name))
}

/** Each extra input of a workflow at its default value. */
export function defaultInputs(workflow) {
  const inputs = {}
  for (const input of workflow?.extraInputs ?? []) {
    if (input.default !== undefined) inputs[input.id] = input.default
    else if (input.type === 'checkbox') inputs[input.id] = false
    else if (input.type === 'select' && input.options?.length)
      inputs[input.id] = input.options[0].value
    else inputs[input.id] = ''
  }
  return inputs
}

const MEMORY_KEY = 'gmtools.image-generation'

/** The workflow, subtype and inputs the GM last used. */
export function readGenerationMemory(storage = globalThis.localStorage) {
  try {
    const saved = JSON.parse(storage?.getItem(MEMORY_KEY) ?? 'null')
    if (saved && typeof saved === 'object') {
      return {
        workflow: typeof saved.workflow === 'string' ? saved.workflow : '',
        subtype: typeof saved.subtype === 'string' ? saved.subtype : '',
        inputs:
          saved.inputs && typeof saved.inputs === 'object' ? saved.inputs : {},
      }
    }
  } catch {
    // Unreadable: start fresh.
  }
  return { workflow: '', subtype: '', inputs: {} }
}

/** Remembers the workflow, subtype and inputs (inputs kept per workflow). */
export function writeGenerationMemory(
  memory,
  storage = globalThis.localStorage,
) {
  try {
    storage?.setItem(MEMORY_KEY, JSON.stringify(memory))
  } catch {
    // Storage full or blocked: the column just forgets.
  }
}
