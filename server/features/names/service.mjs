/**
 * Name generation: builds the prompt, asks the language model and turns its
 * answer into a clean list of names.
 */
import { LlmResponseError } from '../llm/ollama.mjs'

/** Kinds of names the helpers offer, with the words used in the prompt. */
export const NAME_KINDS = {
  person: 'person',
  place: 'place',
  tavern: 'tavern or inn',
  faction: 'faction, guild or organization',
  item: 'item or artifact',
}

export const DEFAULT_NAME_COUNT = 10
const MAX_NAME_COUNT = 20

/** A request the service cannot take. */
export class NameRequestError extends Error {
  constructor(message) {
    super(message)
    this.name = 'NameRequestError'
    this.status = 400
  }
}

/**
 * The prompt for one batch of names.
 *
 * @param {{ kind: string, prompt: string, campaign?: { name?: string, description?: string }, count?: number }} request
 */
export function buildNamePrompt({
  kind,
  prompt,
  campaign = {},
  count = DEFAULT_NAME_COUNT,
}) {
  const setting = campaign.name
    ? `The names are for the Pathfinder Second Edition campaign "${campaign.name}"${
        campaign.description ? ` (${campaign.description})` : ''
      }, so they should fit its setting.\n`
    : ''
  return `Generate a list of ${count} different ${NAME_KINDS[kind] ?? kind} names fulfilling the criteria "${prompt}".
${setting}Answer with a JSON object in exactly this shape:
{"names": [{
"name": "the generated name. If necessary, more than one word can be used",
"meaning": "a short phrase, less than a sentence, of the name's meaning",
"description": "a brief description associated with the name"
}]}
Generate the output only, without additional comments or explanations.`
}

function tryParse(text) {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/**
 * Names from a model's answer, or null when nothing usable is in it.
 * Accepts a bare array or `{ names: [...] }`, ignores think blocks and code
 * fences, and repairs an array that was cut off mid-way.
 *
 * @param {string} text
 * @returns {{ name: string, meaning: string, description: string }[] | null}
 */
export function parseNames(text) {
  const cleaned = String(text ?? '')
    .replace(/<think>[\s\S]*?<\/think>/g, '')
    .replace(/```(?:json)?/g, '')
    .trim()
  let parsed = tryParse(cleaned)
  if (parsed === undefined) {
    // Cut off mid-way: drop the unfinished entry and close the brackets.
    const lastEntry = cleaned.lastIndexOf('}')
    if (lastEntry !== -1) {
      const head = cleaned.slice(0, lastEntry + 1)
      for (const tail of [']', ']}', '}]', '}]}']) {
        parsed = tryParse(head + tail)
        if (parsed !== undefined) break
      }
    }
  }
  const list = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.names)
      ? parsed.names
      : null
  if (!list) return null
  const names = list
    .filter((entry) => typeof entry?.name === 'string' && entry.name.trim())
    .map((entry) => ({
      name: entry.name.trim(),
      meaning: typeof entry.meaning === 'string' ? entry.meaning.trim() : '',
      description:
        typeof entry.description === 'string' ? entry.description.trim() : '',
    }))
  const seen = new Set()
  const unique = names.filter((entry) => {
    const key = entry.name.toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  return unique.length ? unique : null
}

/**
 * @param {{ llm: { generate: Function }, getCampaign?: () => { name?: string, description?: string }, retries?: number }} deps
 */
export function createNameService({
  llm,
  getCampaign = () => ({}),
  retries = 2,
}) {
  /**
   * @param {{ kind: string, prompt: string, count?: number }} request
   */
  async function generateNames({ kind, prompt, count } = {}) {
    if (!Object.hasOwn(NAME_KINDS, kind)) {
      throw new NameRequestError(
        `Unknown name kind "${kind}". Use one of: ${Object.keys(NAME_KINDS).join(', ')}`,
      )
    }
    const criteria = String(prompt ?? '').trim()
    if (!criteria) throw new NameRequestError('Describe the names you want')
    const wanted = Math.min(
      MAX_NAME_COUNT,
      Math.max(1, Number.parseInt(count, 10) || DEFAULT_NAME_COUNT),
    )
    const text = buildNamePrompt({
      kind,
      prompt: criteria,
      campaign: getCampaign(),
      count: wanted,
    })
    for (let attempt = 0; attempt <= retries; attempt++) {
      const answer = await llm.generate(text, { json: true })
      const names = parseNames(answer)
      if (names) return names.slice(0, wanted)
    }
    throw new LlmResponseError(
      `The language model did not return a list of names after ${retries + 1} tries`,
    )
  }

  return { generateNames }
}
