// Image generation on the client: AnyTale's reachability and workflows, the
// generations the server holds, and the server's event stream of them.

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
    fallback: 'Could not keep the image',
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
 * The workflow to use for a subtype: `current` when its orientation fits,
 * otherwise the first workflow that fits, otherwise `current`.
 *
 * @param {object[]} workflows
 * @param {string} subtype
 * @param {string} current - Name of the chosen workflow
 * @returns {string}
 */
export function workflowForSubtype(workflows, subtype, current) {
  const wanted = SUBTYPE_ORIENTATIONS[subtype]
  if (!wanted) return current
  const chosen = workflows.find((w) => w.name === current)
  if (chosen?.orientation === wanted) return current
  return workflows.find((w) => w.orientation === wanted)?.name ?? current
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
