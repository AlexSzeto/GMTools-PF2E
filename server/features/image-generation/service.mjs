/**
 * Image generation service: AnyTale's image workflows, the GM's generation
 * jobs and the step that keeps a finished image in the campaign.
 *
 * A finished image waits in a staging folder (`server/database/generated/`
 * by default), outside the campaign, until the GM keeps or discards it. Each
 * staged image has a `<id>.json` beside it, so results come back after a
 * restart. Running jobs live only in memory.
 */
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { log } from '../../core/logger.mjs'
import { slugify } from '../campaign/service.mjs'
import { IMAGE_SUBTYPES } from '../../../public/js/shared/image-subtypes.mjs'

/** A request the service refuses (HTTP status in `status`). */
export class GenerationRequestError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.name = 'GenerationRequestError'
    this.status = status
  }
}

/** Extra inputs DM Tools sets itself instead of offering them. */
const FIXED_INPUTS = { imageFormat: 'png' }

/** Extra input types the column can show. */
const INPUT_TYPES = new Set([
  'select',
  'number',
  'checkbox',
  'text',
  'textarea',
])

/** The longest prompt the service passes on. */
export const MAX_PROMPT_LENGTH = 4000

/**
 * Whether an AnyTale workflow makes an image from text alone.
 * @param {object} workflow
 */
export function isTextToImage(workflow) {
  return (
    workflow &&
    typeof workflow.name === 'string' &&
    workflow.type === 'image' &&
    !Number(workflow.inputImages) &&
    !Number(workflow.inputAudios) &&
    !workflow.hidden
  )
}

/**
 * A workflow as the column sees it: its name, orientation and the extra
 * inputs the GM may set.
 * @param {object} workflow
 */
export function toClientWorkflow(workflow) {
  const extraInputs = (
    Array.isArray(workflow.extraInputs) ? workflow.extraInputs : []
  )
    .filter(
      (input) =>
        input &&
        typeof input.id === 'string' &&
        !(input.id in FIXED_INPUTS) &&
        INPUT_TYPES.has(input.type),
    )
    .map((input) => ({
      id: input.id,
      type: input.type,
      label: typeof input.label === 'string' ? input.label : input.id,
      ...(input.default !== undefined ? { default: input.default } : {}),
      ...(Array.isArray(input.options) && input.options.length
        ? {
            options: input.options
              .filter((o) => o && o.value !== undefined)
              .map((o) => ({
                label: String(o.label ?? o.value),
                value: o.value,
              })),
          }
        : {}),
    }))
  return {
    name: workflow.name,
    orientation:
      typeof workflow.orientation === 'string'
        ? workflow.orientation
        : 'portrait',
    optionalPrompt: Boolean(workflow.optionalPrompt),
    extraInputs,
  }
}

/** A short name for a generation: the first words of its prompt. */
export function nameFromPrompt(prompt) {
  const words = String(prompt ?? '')
    .replace(/[^\p{L}\p{N}\s'-]+/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6)
  return words.join(' ') || 'Generated image'
}

function cleanText(value, max = 200) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

/** A JSON-safe copy of the caller's context (its source document), or null. */
function cleanContext(context) {
  if (!context || typeof context !== 'object' || Array.isArray(context)) {
    return null
  }
  const text = JSON.stringify(context)
  if (text.length > 2000) {
    throw new GenerationRequestError('The generation context is too large')
  }
  return JSON.parse(text)
}

/**
 * @param {{
 *   client: ReturnType<import('./anytale-client.mjs').createAnyTaleClient>,
 *   images: ReturnType<import('../images/service.mjs').createImageLibraryService>,
 *   stagingDir: string,
 *   now?: () => number,
 * }} deps
 */
export function createImageGenerationService({
  client,
  images,
  stagingDir,
  now = () => Date.now(),
}) {
  /** id → job (newest last) */
  const jobs = new Map()
  /** id → { stop, taskId } for running jobs */
  const running = new Map()
  const listeners = new Set()

  function stagedPath(id, ext) {
    return path.join(stagingDir, `${id}${ext}`)
  }

  /** The job as clients see it. */
  function view(job) {
    const { ext, ...rest } = job
    return {
      ...rest,
      ...(job.status === 'done'
        ? { imageUrl: `/api/image-generation/jobs/${job.id}/image` }
        : {}),
    }
  }

  function list() {
    return [...jobs.values()].reverse().map(view)
  }

  function emit() {
    const snapshot = list()
    for (const listener of listeners) {
      try {
        listener(snapshot)
      } catch (error) {
        log('image-generation', 'warn', `A listener failed: ${error.message}`)
      }
    }
  }

  function update(job, changes) {
    Object.assign(job, changes)
    emit()
  }

  /** Brings back the staged results of an earlier run. */
  function loadStaged() {
    if (!fs.existsSync(stagingDir)) return
    const entries = []
    for (const file of fs.readdirSync(stagingDir)) {
      if (!file.endsWith('.json')) continue
      try {
        const job = JSON.parse(
          fs.readFileSync(path.join(stagingDir, file), 'utf8'),
        )
        if (
          job?.status === 'done' &&
          typeof job.id === 'string' &&
          typeof job.ext === 'string' &&
          fs.existsSync(stagedPath(job.id, job.ext))
        ) {
          entries.push(job)
        }
      } catch (error) {
        log('image-generation', 'warn', `Skipped ${file}: ${error.message}`)
      }
    }
    entries.sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0))
    for (const job of entries) jobs.set(job.id, job)
    if (entries.length) {
      log(
        'image-generation',
        'info',
        `${entries.length} unsaved result(s) waiting`,
      )
    }
  }

  function removeStaged(job) {
    if (job.ext) fs.rmSync(stagedPath(job.id, job.ext), { force: true })
    fs.rmSync(stagedPath(job.id, '.json'), { force: true })
  }

  /** AnyTale's text-to-image workflows, as the column sees them. */
  async function listWorkflows() {
    const all = await client.listWorkflows()
    return all.filter(isTextToImage).map(toClientWorkflow)
  }

  /**
   * Whether AnyTale answers.
   * @returns {Promise<{ reachable: boolean, url: string, message?: string }>}
   */
  async function status() {
    try {
      await client.listWorkflows()
      return { reachable: true, url: client.base }
    } catch (error) {
      return { reachable: false, url: client.base, message: error.message }
    }
  }

  /** Checks a request against the chosen workflow and fills its fixed inputs. */
  function buildRequest(body, workflow) {
    const prompt = cleanText(body.prompt, MAX_PROMPT_LENGTH)
    if (!prompt && !workflow.optionalPrompt) {
      throw new GenerationRequestError('Write a prompt to generate from')
    }
    const offered = new Map(
      toClientWorkflow(workflow).extraInputs.map((i) => [i.id, i]),
    )
    const inputs = {}
    const given =
      body.inputs &&
      typeof body.inputs === 'object' &&
      !Array.isArray(body.inputs)
        ? body.inputs
        : {}
    for (const [id, value] of Object.entries(given)) {
      const input = offered.get(id)
      if (!input) {
        throw new GenerationRequestError(
          `"${id}" is not an input of ${workflow.name}`,
        )
      }
      if (input.type === 'checkbox') inputs[id] = Boolean(value)
      else if (input.type === 'number') {
        const n = Number(value)
        if (!Number.isFinite(n)) {
          throw new GenerationRequestError(`${input.label} must be a number`)
        }
        inputs[id] = n
      } else inputs[id] = typeof value === 'string' ? value : String(value)
    }
    for (const [id, value] of Object.entries(FIXED_INPUTS)) {
      if ((workflow.extraInputs ?? []).some((i) => i?.id === id)) {
        inputs[id] = value
      }
    }
    const seed = Number(body.seed)
    return {
      prompt,
      name: cleanText(body.name, 80) || nameFromPrompt(prompt),
      inputs,
      ...(Number.isInteger(seed) && seed >= 0 ? { seed } : {}),
    }
  }

  async function run(job, request) {
    try {
      const taskId = await client.startGeneration({
        workflow: job.workflow,
        prompt: request.prompt,
        name: request.name,
        ...(request.seed !== undefined ? { seed: request.seed } : {}),
        ...request.inputs,
      })
      if (job.status === 'cancelled') {
        await client.cancel(taskId).catch(() => {})
        return
      }
      let finished = null
      const follow = client.followTask(taskId, ({ type, message }) => {
        if (type === 'progress') {
          update(job, {
            status: 'running',
            progress: Math.max(
              0,
              Math.min(99, Number(message?.progress?.percentage) || 0),
            ),
            step: cleanText(message?.progress?.currentStep, 120) || job.step,
          })
        } else {
          finished = { type, message }
        }
      })
      running.set(job.id, { stop: follow.stop, taskId })
      update(job, { status: 'running', step: 'Waiting for AnyTale' })
      await follow.done
      running.delete(job.id)
      if (job.status === 'cancelled') return
      if (!finished || finished.type === 'cancelled') {
        update(job, { status: 'cancelled', finishedAt: now() })
        return
      }
      if (finished.type === 'error') {
        const error = finished.message?.error ?? {}
        const detail =
          error.details && error.details !== 'Unknown error'
            ? ` (${error.details})`
            : ''
        update(job, {
          status: 'failed',
          error: `${error.message || 'AnyTale could not generate the image'}${detail}`,
          finishedAt: now(),
        })
        return
      }
      const result = finished.message?.result ?? {}
      update(job, { step: 'Fetching the image', progress: 99 })
      const { data, ext } = await client.download(result.imageUrl)
      fs.mkdirSync(stagingDir, { recursive: true })
      fs.writeFileSync(stagedPath(job.id, ext), data)
      Object.assign(job, {
        status: 'done',
        progress: 100,
        step: '',
        ext,
        finishedAt: now(),
        // AnyTale's own caption fields, when its workflow writes them.
        caption: {
          name: cleanText(result.name, 80),
          description: cleanText(result.description, 4000),
          seed: Number.isFinite(Number(result.seed))
            ? Number(result.seed)
            : undefined,
        },
      })
      fs.writeFileSync(
        stagedPath(job.id, '.json'),
        JSON.stringify(job, null, 2) + '\n',
      )
      log(
        'image-generation',
        'info',
        `Generated ${job.id} with ${job.workflow}`,
      )
      emit()
    } catch (error) {
      running.delete(job.id)
      if (job.status === 'cancelled') return
      log(
        'image-generation',
        'warn',
        `Generation ${job.id} failed: ${error.message}`,
      )
      update(job, {
        status: 'failed',
        error: error.message,
        finishedAt: now(),
      })
    }
  }

  /**
   * Starts a generation.
   * @param {*} body - `{ workflow, prompt, name?, seed?, inputs?, subtype?, context? }`
   * @returns {Promise<object>} The new job
   */
  async function start(body = {}) {
    const workflowName = cleanText(body.workflow, 200)
    if (!workflowName) {
      throw new GenerationRequestError('Pick a workflow to generate with')
    }
    const workflow = (await client.listWorkflows()).find(
      (w) => w.name === workflowName && isTextToImage(w),
    )
    if (!workflow) {
      throw new GenerationRequestError(
        `AnyTale has no image workflow named "${workflowName}"`,
      )
    }
    const request = buildRequest(body, workflow)
    const subtype = IMAGE_SUBTYPES.includes(body.subtype) ? body.subtype : ''
    const job = {
      id: crypto.randomUUID(),
      status: 'starting',
      progress: 0,
      step: 'Sending to AnyTale',
      workflow: workflowName,
      prompt: request.prompt,
      name: request.name,
      inputs: request.inputs,
      subtype,
      context: cleanContext(body.context),
      createdAt: now(),
    }
    jobs.set(job.id, job)
    emit()
    run(job, request)
    return view(job)
  }

  function find(id) {
    const job = jobs.get(String(id))
    if (!job) throw new GenerationRequestError('No such generation', 404)
    return job
  }

  /** Stops a generation that has not finished. */
  async function cancel(id) {
    const job = find(id)
    if (job.status !== 'starting' && job.status !== 'running') {
      throw new GenerationRequestError('That generation has already ended', 409)
    }
    const live = running.get(job.id)
    running.delete(job.id)
    update(job, { status: 'cancelled', finishedAt: now(), step: '' })
    if (live) {
      live.stop()
      await client.cancel(live.taskId).catch((error) => {
        log('image-generation', 'warn', `Cancel ${job.id}: ${error.message}`)
      })
    }
    return view(job)
  }

  /** Drops a result (or a failed or cancelled job) without keeping it. */
  function discard(id) {
    const job = find(id)
    if (job.status === 'starting' || job.status === 'running') {
      throw new GenerationRequestError('Cancel the generation first', 409)
    }
    jobs.delete(job.id)
    if (job.status === 'done') removeStaged(job)
    emit()
  }

  /** The staged image file of a finished job. */
  function imageFile(id) {
    const job = find(id)
    if (job.status !== 'done') {
      throw new GenerationRequestError('That generation has no image yet', 409)
    }
    return stagedPath(job.id, job.ext)
  }

  /**
   * Imports a finished image into the campaign's image library.
   * @param {string} id
   * @param {*} details - `{ label, subtype, tags, fileName? }`
   * @returns {{ image: object, context: object|null }} The library entry and
   *   the job's context
   */
  function keep(id, details = {}) {
    const job = find(id)
    if (job.status !== 'done') {
      throw new GenerationRequestError('That generation has no image yet', 409)
    }
    const label = cleanText(details.label, 120) || job.caption?.name || job.name
    const base =
      slugify(cleanText(details.fileName, 120) || label) || 'generated-image'
    const data = fs.readFileSync(stagedPath(job.id, job.ext))
    const image = images.upload({
      name: `${base}${job.ext}`,
      data,
      details: {
        label,
        subtype: details.subtype ?? job.subtype ?? '',
        tags: Array.isArray(details.tags) ? details.tags : [],
      },
    })
    jobs.delete(job.id)
    removeStaged(job)
    log('image-generation', 'info', `Kept ${job.id} as ${image.path}`)
    emit()
    return { image, context: job.context ?? null }
  }

  /** Calls `listener(jobs)` after every change. Returns the unsubscribe. */
  function subscribe(listener) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  /** Stops following every running job (for shutdown and tests). */
  function close() {
    for (const live of running.values()) live.stop()
    running.clear()
  }

  loadStaged()

  return {
    status,
    listWorkflows,
    list,
    start,
    cancel,
    discard,
    keep,
    imageFile,
    subscribe,
    close,
  }
}
