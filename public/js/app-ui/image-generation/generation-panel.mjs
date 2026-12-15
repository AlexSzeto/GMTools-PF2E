// The Image Generation column: a form that sends a prompt to AnyTale through
// the server, and the list of generations with their progress, results and
// Keep / Discard / Cancel. Keep saves the image at once and opens the image
// details modal to name and tag it.
import { html } from 'htm/preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Checkbox } from '../../custom-ui/io/checkbox.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { Textarea } from '../../custom-ui/io/textarea.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, H2, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { IMAGE_THUMB_SIZE, ImageDetailsModal } from '../images/images-panel.mjs'
import { openImageSourcePreview } from '../images/image-preview-panel.mjs'
import { announceLibraryChange, imageTarget } from '../images/image-library.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { PanelActions } from '../workspace/panel-actions.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import {
  cancelGeneration,
  defaultInputs,
  discardGeneration,
  fetchGenerationStatus,
  fetchGenerations,
  fetchWorkflows,
  keepGeneration,
  readGenerationMemory,
  startGeneration,
  watchGenerations,
  workflowForSubtype,
  writeGenerationMemory,
  fetchAnyTaleHosts,
  chooseAnyTaleHost,
} from './generation-api.mjs'
import { ErrorPanel } from '../error-panel.mjs'

/** The status word shown beside each generation, as plain text. */
const STATUS_TEXT = {
  starting: 'starting',
  running: 'running',
  done: 'ready',
  failed: 'failed',
  cancelled: 'cancelled',
}

function panelClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 100%;
    & .form,
    & .inputs {
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.small.gap};
    }
    & .form .submit {
      margin-top: ${theme.spacing.small.gap};
    }
    & .results {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.medium.gap};
    }
    & .result {
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.small.gap};
      padding: ${theme.spacing.small.padding};
      border-radius: ${theme.border.radius.small};
      background: ${theme.colors.background.secondary};
    }
    & .result .name {
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    & .result .body {
      display: flex;
      gap: ${theme.spacing.medium.gap};
    }
    /* The same square as the Images column's grid; the picture is cropped. */
    & .result .thumb {
      flex: none;
      width: ${IMAGE_THUMB_SIZE};
      height: ${IMAGE_THUMB_SIZE};
      border-radius: ${theme.border.radius.tiny};
      background: ${theme.colors.background.tertiary};
      overflow: hidden;
    }
    & .result .thumb img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
      cursor: zoom-in;
    }
    & .result .side {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: ${theme.spacing.small.gap};
    }
    & .bar {
      height: 6px;
      border-radius: 3px;
      background: ${theme.colors.background.tertiary};
      overflow: hidden;
    }
    & .bar > div {
      height: 100%;
      background: ${theme.colors.primary.background};
      transition: width 0.3s;
    }
  `
}

/** One extra input of the chosen workflow, by its type. */
function ExtraInput({ input, value, onChange }) {
  const id = `image-generation-input-${input.id}`
  switch (input.type) {
    case 'select':
      return html`<${Select}
        id=${id}
        label=${input.label}
        size="small"
        widthScale="full"
        options=${input.options ?? []}
        value=${value}
        onChange=${(e) => onChange(e.target.value)}
      />`
    case 'checkbox':
      return html`<${Checkbox}
        id=${id}
        size="small"
        label=${input.label}
        checked=${Boolean(value)}
        onChange=${(e) => onChange(e.target.checked)}
      />`
    case 'number':
      return html`<${Input}
        id=${id}
        type="number"
        label=${input.label}
        size="small"
        widthScale="normal"
        value=${value}
        onInput=${(e) => onChange(e.target.value)}
      />`
    case 'textarea':
      return html`<${Textarea}
        id=${id}
        label=${input.label}
        size="small"
        rows=${2}
        value=${value}
        onInput=${(e) => onChange(e.target.value)}
      />`
    default:
      return html`<${Input}
        id=${id}
        label=${input.label}
        size="small"
        widthScale="full"
        value=${value}
        onInput=${(e) => onChange(e.target.value)}
      />`
  }
}

/** The progress bar with the step it is on; full once the image is ready. */
function Progress({ job }) {
  const pct =
    job.status === 'done'
      ? 100
      : Math.max(0, Math.min(100, Math.round(job.progress ?? 0)))
  const live = job.status === 'starting' || job.status === 'running'
  return html`<div>
    <div
      class="bar"
      role="progressbar"
      aria-valuemin="0"
      aria-valuemax="100"
      aria-valuenow=${pct}
      aria-label=${`Progress of ${job.name}`}
    >
      <div style=${{ width: `${pct}%` }}></div>
    </div>
    ${live && html`<${Caption}>${job.step || 'Working'} · ${pct}%<//>`}
  </div>`
}

/**
 * One generation: its name and status on top; under them the cropped
 * picture once it is ready, and beside it the progress bar over the actions.
 */
function Result({ job, keeping, onKeep, onDiscard, onCancel, onView }) {
  const live = job.status === 'starting' || job.status === 'running'
  const name = job.caption?.name || job.name
  return html`<li class="result" data-generation=${job.id}>
    <${HorizontalLayout} gap="small" alignItems="baseline">
      <strong class="name" title=${job.prompt}>${name}</strong>
      <${Caption} style=${{ margin: 0 }} data-generation-status
        >${STATUS_TEXT[job.status] ?? STATUS_TEXT.starting}<//
      >
    <//>
    <div class="body">
      <div class="thumb">
        ${
          job.status === 'done' &&
          html`<img
            src=${job.imageUrl}
            alt=${name}
            title=${job.caption?.description || 'Click to view full size'}
            onClick=${() => onView(job)}
            onContextMenu=${(event) => {
              event.preventDefault()
              event.stopPropagation()
              showContextMenu({
                x: event.clientX,
                y: event.clientY,
                items: [
                  {
                    id: 'view',
                    label: 'View full size',
                    icon: 'image',
                    run: () => onView(job),
                  },
                  {
                    id: 'keep',
                    label: 'Keep in library',
                    icon: 'image-add',
                    run: () => onKeep(job),
                  },
                  {
                    id: 'discard',
                    label: 'Discard',
                    icon: 'trash',
                    run: () => onDiscard(job),
                  },
                ],
              })
            }}
          />`
        }
      </div>
      <div class="side">
        ${
          job.status === 'failed'
            ? html`<${ErrorPanel}
                error=${job.error || 'The generation failed.'}
              />`
            : html`<${Progress} job=${job} />`
        }
        <${HorizontalLayout} gap="small" justifyContent="flex-end">
          ${
            live &&
            html`<${Button}
              type="button"
              size="small"
              color="secondary"
              icon="stop"
              onClick=${() => onCancel(job)}
              >Cancel<//
            >`
          }
          ${
            job.status === 'done' &&
            html`<${Button}
              type="button"
              size="small"
              color="primary"
              icon="image-add"
              loading=${keeping}
              onClick=${() => onKeep(job)}
              >Keep<//
            >`
          }
          ${
            !live &&
            html`<${Button}
              type="button"
              size="small"
              color="secondary"
              icon="trash"
              onClick=${() => onDiscard(job)}
              >${job.status === 'done' ? 'Discard' : 'Remove'}<//
            >`
          }
        <//>
      </div>
    </div>
  </li>`
}

/**
 * @param {{ request?: object, onKept?: (result: object) => void,
 *   watch?: typeof watchGenerations, storage?: Storage, registry?: object,
 *   links?: object }} props
 *   `request` fills the form when it changes: `{ prompt, subtype, context }`;
 *   its subtype picks a workflow that suits it and becomes the kept image's
 *   subtype. `onKept` hears `{ image, context }` once the details modal
 *   after a Keep closes, with the image's details as they stand then.
 */
export function GenerationPanel({
  request = null,
  onKept = () => {},
  watch = watchGenerations,
  storage = globalThis.localStorage,
  registry = panels,
  links = linkActions,
}) {
  const theme = currentTheme.value
  const memory = useRef(readGenerationMemory(storage))
  const [status, setStatus] = useState(null)
  const [workflows, setWorkflows] = useState(null)
  const [workflow, setWorkflowState] = useState(memory.current.workflow)
  // Only a helper's request sets the subtype; the form does not ask for it,
  // since the details modal after Keep does.
  const [subtype, setSubtypeState] = useState('')
  const [inputs, setInputs] = useState({})
  const [prompt, setPrompt] = useState('')
  const [context, setContext] = useState(null)
  const [jobs, setJobs] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [keeping, setKeeping] = useState(null)
  const [editing, setEditing] = useState(null)
  const [hosts, setHosts] = useState(null)

  const remember = (next) => {
    memory.current = { ...memory.current, ...next }
    writeGenerationMemory(memory.current, storage)
  }

  const inputsFor = (name, list = workflows ?? []) => {
    const chosen = list.find((w) => w.name === name)
    return {
      ...defaultInputs(chosen),
      ...(memory.current.inputs?.[name] ?? {}),
    }
  }

  const setWorkflow = (name, list = workflows ?? []) => {
    setWorkflowState(name)
    setInputs(inputsFor(name, list))
    remember({ workflow: name })
  }

  const setInput = (id, value) => {
    const next = { ...inputs, [id]: value }
    setInputs(next)
    remember({ inputs: { ...memory.current.inputs, [workflow]: next } })
  }

  const connect = async () => {
    setError(null)
    setStatus(null)
    try {
      const found = await fetchGenerationStatus()
      setStatus(found)
      if (!found.reachable) return setWorkflows(null)
      const list = await fetchWorkflows()
      setWorkflows(list)
      const name = list.some((w) => w.name === workflow)
        ? workflow
        : (list[0]?.name ?? '')
      setWorkflowState(name)
      setInputs(inputsFor(name, list))
    } catch (err) {
      setStatus({ reachable: false, message: err.message })
      setWorkflows(null)
    }
  }

  useEffect(() => {
    connect()
    loadHosts()
    fetchGenerations()
      .then(setJobs)
      .catch(() => {})
    return watch(setJobs)
  }, [])

  // A request from a helper fills the form.
  useEffect(() => {
    if (!request) return
    if (typeof request.prompt === 'string') setPrompt(request.prompt)
    setContext(request.context ?? null)
    setSubtypeState(request.subtype ?? '')
    if (request.subtype) {
      if (workflows) {
        const name = workflowForSubtype(workflows, request.subtype, workflow)
        if (name !== workflow) setWorkflow(name)
      }
    }
  }, [request])

  // Once the workflows arrive, match a subtype that came before them.
  useEffect(() => {
    if (!workflows || !subtype) return
    const name = workflowForSubtype(workflows, subtype, workflow)
    if (name !== workflow) setWorkflow(name, workflows)
  }, [workflows])

  const chosen = workflows?.find((w) => w.name === workflow) ?? null
  const canGenerate =
    Boolean(chosen) && (prompt.trim() || chosen.optionalPrompt) && !busy

  const generate = async (event) => {
    event?.preventDefault()
    if (!canGenerate) return
    setBusy(true)
    setError(null)
    try {
      const job = await startGeneration({
        workflow,
        prompt: prompt.trim(),
        subtype,
        inputs,
        ...(context ? { context } : {}),
      })
      setJobs((list) => [job, ...list.filter((j) => j.id !== job.id)])
      setContext(null)
    } catch (err) {
      setError(err.message)
      // AnyTale may have gone away: check again.
      fetchGenerationStatus()
        .then(setStatus)
        .catch(() => {})
    } finally {
      setBusy(false)
    }
  }

  const onKeyDown = (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey))
      generate(event)
  }

  const act = (fn) => async (job) => {
    setError(null)
    try {
      await fn(job.id)
      if (fn === discardGeneration)
        setJobs((list) => list.filter((j) => j.id !== job.id))
    } catch (err) {
      setError(err.message)
    }
  }

  // Keep saves the image in the library at once, with the generation's
  // name and subtype; the details modal then names and tags it.
  const keep = async (job) => {
    if (keeping) return
    setKeeping(job.id)
    setError(null)
    try {
      const result = await keepGeneration(job.id, {})
      setJobs((list) => list.filter((j) => j.id !== job.id))
      announceLibraryChange()
      setEditing(result)
    } catch (err) {
      setError(err.message)
    } finally {
      setKeeping(null)
    }
  }

  const finishEditing = (image) => {
    const result = { ...editing, image }
    setEditing(null)
    onKept(result)
  }

  const loadHosts = () =>
    fetchAnyTaleHosts()
      .then(setHosts)
      .catch(() => setHosts(null))

  const switchHost = async (name) => {
    if (!hosts || name === hosts.current) return
    setError(null)
    try {
      setHosts(await chooseAnyTaleHost(name))
      await connect()
    } catch (err) {
      setError(err.message)
    }
  }

  const view = (job) =>
    openImageSourcePreview(registry, {
      src: job.imageUrl,
      title: job.caption?.name || job.name,
      caption: job.caption?.description,
    })

  const reachable = status?.reachable === true

  return html`
    <div class=${panelClass(theme)} data-image-generation-panel>
      <${PanelActions} label="Image generation actions">
        ${
          hosts?.hosts?.length > 1 &&
          html`<${Select}
            id="image-generation-host"
            size="small"
            widthScale="auto"
            tooltip="Which computer runs AnyTale, for images and names"
            options=${hosts.hosts.map((h) => ({
              label: `AnyTale on ${h.name}`,
              value: h.name,
              tooltip: h.url,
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
          onClick=${connect}
          title="Ask AnyTale again for its workflows"
          >Reconnect<//
        >
      <//>
      ${status === null && html`<${Caption}>Asking AnyTale for its workflows…<//>`}
      ${
        status &&
        !reachable &&
        html`<${ErrorPanel}
          data-generation-unreachable
          error=${`AnyTale isn't reachable${status.url ? ` at ${status.url}` : ''}, so images can't be generated right now. Everything else works as usual.${status.message ? ` (${status.message})` : ''}`}
        />`
      }
      ${
        reachable &&
        workflows?.length === 0 &&
        html`<${Caption}>AnyTale has no image workflows to offer.<//>`
      }
      ${
        reachable &&
        workflows?.length > 0 &&
        html`<form
          class="form"
          onSubmit=${generate}
          aria-label="Generate an image"
        >
          <${Select}
            id="image-generation-workflow"
            label="Workflow"
            size="small"
            widthScale="full"
            options=${workflows.map((w) => ({ label: w.name, value: w.name }))}
            value=${workflow}
            onChange=${(e) => setWorkflow(e.target.value)}
          />
          <${Textarea}
            label="Prompt"
            id="image-generation-prompt"
            widthScale="full"
            rows=${4}
            placeholder="A weathered half-orc priest in grey robes, lantern light"
            value=${prompt}
            onInput=${(e) => setPrompt(e.target.value)}
            onKeyDown=${onKeyDown}
          />
          ${
            chosen?.extraInputs?.length > 0 &&
            html`<div class="inputs">
              ${chosen.extraInputs.map(
                (input) =>
                  html`<${ExtraInput}
                    key=${input.id}
                    input=${input}
                    value=${inputs[input.id] ?? ''}
                    onChange=${(value) => setInput(input.id, value)}
                  />`,
              )}
            </div>`
          }
          ${
            context?.path &&
            html`<${Caption}>A kept image goes into ${context.path}.<//>`
          }
          <${HorizontalLayout}
            class="submit"
            gap="small"
            justifyContent="flex-end"
          >
            <${Button}
              type="submit"
              color="primary"
              icon="sparkles"
              disabled=${!canGenerate}
              loading=${busy}
              title="Generate (Ctrl+Enter)"
              >Generate<//
            >
          <//>
        </form>`
      }
      <${ErrorPanel} error=${error} />
      ${
        jobs.length > 0 &&
        html`<${H2} id="image-generation-results" style=${{ margin: 0 }}>
            Generate Results
          <//>
          <ul class="results" aria-labelledby="image-generation-results">
            ${jobs.map(
              (job) =>
                html`<${Result}
                  key=${job.id}
                  job=${job}
                  keeping=${keeping === job.id}
                  onKeep=${keep}
                  onDiscard=${act(discardGeneration)}
                  onCancel=${act(cancelGeneration)}
                  onView=${view}
                />`,
            )}
          </ul>`
      }
      ${
        editing &&
        html`<${ImageDetailsModal}
          key=${editing.image.path}
          image=${editing.image}
          actions=${links
            .getLinkActions(imageTarget(editing.image.path))
            .filter((action) => action.id !== 'edit-details')}
          onSaved=${announceLibraryChange}
          onClose=${finishEditing}
        />`
      }
    </div>
  `
}
