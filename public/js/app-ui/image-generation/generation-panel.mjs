// The Image Generation column: a form that sends a prompt to AnyTale through
// the server, and the list of generations with their progress, results and
// Keep / Discard / Cancel.
import { html } from 'htm/preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Checkbox } from '../../custom-ui/io/checkbox.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Pill } from '../../custom-ui/io/pill.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { Textarea } from '../../custom-ui/io/textarea.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { SubtypeSelect } from '../images/images-panel.mjs'
import { parseTags } from '../images/image-library.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { PanelActions } from '../workspace/panel-actions.mjs'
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
} from './generation-api.mjs'

const STATUS_PILLS = {
  starting: { text: 'starting', color: 'secondary' },
  running: { text: 'running', color: 'warning' },
  done: { text: 'ready', color: 'success' },
  failed: { text: 'failed', color: 'danger' },
  cancelled: { text: 'cancelled', color: 'secondary' },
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
    & .result img {
      width: 100%;
      max-height: 420px;
      object-fit: contain;
      border-radius: ${theme.border.radius.tiny};
      background: ${theme.colors.background.tertiary};
      cursor: zoom-in;
    }
    & .result .prompt {
      margin: 0;
      color: ${theme.colors.text.secondary};
      font-size: ${theme.typography.fontSize.small};
      overflow-wrap: anywhere;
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

function fullClass() {
  return css`
    display: flex;
    justify-content: center;
    & img {
      max-width: 100%;
      max-height: 80vh;
      object-fit: contain;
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

/** Label, subtype and tags for a generated image, then Keep. */
function KeepModal({ job, onKeep, onClose }) {
  const [draft, setDraft] = useState({
    label: job.caption?.name || job.name || '',
    subtype: job.subtype ?? '',
    tags: '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const keep = async () => {
    if (!draft.label.trim()) return setError('A label is needed.')
    setBusy(true)
    setError(null)
    try {
      await onKeep({
        label: draft.label.trim(),
        subtype: draft.subtype,
        tags: parseTags(draft.tags),
      })
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return html`<${Modal}
    isOpen=${true}
    onClose=${onClose}
    title="Keep image"
    size="medium"
  >
    <div class=${panelClass(currentTheme.value)} data-keep-generation=${job.id}>
      <img
        src=${job.imageUrl}
        alt=${draft.label}
        style=${{ maxHeight: '240px', objectFit: 'contain' }}
      />
      <${Input}
        label="Label"
        id="image-generation-keep-label"
        size="small"
        widthScale="full"
        value=${draft.label}
        onInput=${(e) => setDraft({ ...draft, label: e.target.value })}
      />
      <${SubtypeSelect}
        id="image-generation-keep-subtype"
        label="Subtype"
        emptyLabel="None"
        value=${draft.subtype}
        onChange=${(subtype) => setDraft({ ...draft, subtype })}
      />
      <${Input}
        label="Tags (comma-separated)"
        id="image-generation-keep-tags"
        size="small"
        widthScale="full"
        placeholder="ally, temple"
        value=${draft.tags}
        onInput=${(e) => setDraft({ ...draft, tags: e.target.value })}
      />
      ${error && html`<${Caption} role="alert">${error}<//>`}
      <${HorizontalLayout} gap="small">
        <${Button}
          size="small"
          color="primary"
          icon="image-add"
          loading=${busy}
          onClick=${keep}
          >Keep in library<//
        >
      <//>
    </div>
  <//>`
}

function Progress({ job }) {
  const pct = Math.max(0, Math.min(100, Math.round(job.progress ?? 0)))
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
    <${Caption}>${job.step || 'Working'} · ${pct}%<//>
  </div>`
}

function Result({ job, onKeep, onDiscard, onCancel, onView }) {
  const pill = STATUS_PILLS[job.status] ?? STATUS_PILLS.starting
  const live = job.status === 'starting' || job.status === 'running'
  return html`<li class="result" data-generation=${job.id}>
    <${HorizontalLayout} gap="small" alignItems="center">
      <strong style=${{ flex: 1 }}>${job.caption?.name || job.name}</strong>
      <${Pill} size="small" color=${pill.color}>${pill.text}<//>
    <//>
    <p class="prompt">${job.prompt}</p>
    ${live && html`<${Progress} job=${job} />`}
    ${
      job.status === 'done' &&
      html`<img
        src=${job.imageUrl}
        alt=${job.caption?.name || job.name}
        title="Click or right-click to view full size"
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
    ${
      job.status === 'done' &&
      job.caption?.description &&
      html`<${Caption}>${job.caption.description}<//>`
    }
    ${job.status === 'failed' && html`<${Caption} role="alert">${job.error || 'The generation failed.'}<//>`}
    <${HorizontalLayout} gap="small">
      ${
        live &&
        html`<${Button}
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
          size="small"
          color="primary"
          icon="image-add"
          onClick=${() => onKeep(job)}
          >Keep<//
        >`
      }
      ${
        !live &&
        html`<${Button}
          size="small"
          color="secondary"
          icon="trash"
          onClick=${() => onDiscard(job)}
          >${job.status === 'done' ? 'Discard' : 'Remove'}<//
        >`
      }
    <//>
  </li>`
}

/**
 * @param {{ request?: object, onKept?: (result: object) => void,
 *   watch?: typeof watchGenerations, storage?: Storage }} props
 *   `request` fills the form when it changes: `{ prompt, subtype, context }`.
 *   `onKept` hears `{ image, context }` after each Keep.
 */
export function GenerationPanel({
  request = null,
  onKept = () => {},
  watch = watchGenerations,
  storage = globalThis.localStorage,
}) {
  const theme = currentTheme.value
  const memory = useRef(readGenerationMemory(storage))
  const [status, setStatus] = useState(null)
  const [workflows, setWorkflows] = useState(null)
  const [workflow, setWorkflowState] = useState(memory.current.workflow)
  const [subtype, setSubtypeState] = useState(memory.current.subtype)
  const [inputs, setInputs] = useState({})
  const [prompt, setPrompt] = useState('')
  const [context, setContext] = useState(null)
  const [jobs, setJobs] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [keeping, setKeeping] = useState(null)
  const [viewing, setViewing] = useState(null)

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

  const setSubtype = (next, list = workflows ?? []) => {
    setSubtypeState(next)
    remember({ subtype: next })
    const name = workflowForSubtype(list, next, workflow)
    if (name !== workflow) setWorkflow(name, list)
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
    if (request.subtype) {
      setSubtypeState(request.subtype)
      remember({ subtype: request.subtype })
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

  const keep = async (details) => {
    const result = await keepGeneration(keeping.id, details)
    setJobs((list) => list.filter((j) => j.id !== keeping.id))
    setKeeping(null)
    onKept(result)
  }

  const reachable = status?.reachable === true

  return html`
    <div class=${panelClass(theme)} data-image-generation-panel>
      <${PanelActions} label="Image generation actions">
        <${Button}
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
        html`<${Caption} role="alert" data-generation-unreachable>
          AnyTale isn't reachable${status.url ? ` at ${status.url}` : ''}, so
          images can't be generated right now. Everything else works as usual.
          ${status.message ? ` (${status.message})` : ''}
        <//>`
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
          <${HorizontalLayout} gap="small" alignItems="end">
            <${SubtypeSelect}
              id="image-generation-subtype"
              label="Subtype"
              emptyLabel="None"
              value=${subtype}
              onChange=${(next) => setSubtype(next)}
            />
            <${Select}
              id="image-generation-workflow"
              label="Workflow"
              size="small"
              widthScale="full"
              options=${workflows.map((w) => ({
                label: `${w.name} (${w.orientation})`,
                value: w.name,
              }))}
              value=${workflow}
              onChange=${(e) => setWorkflow(e.target.value)}
            />
          <//>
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
          <${HorizontalLayout} gap="small">
            <${Button}
              color="primary"
              icon="sparkles"
              onClick=${generate}
              disabled=${!canGenerate}
              loading=${busy}
              title="Generate (Ctrl+Enter)"
              >Generate<//
            >
          <//>
        </form>`
      }
      ${error && html`<${Caption} role="alert">${error}<//>`}
      ${
        jobs.length > 0 &&
        html`<ul class="results" aria-label="Generations">
          ${jobs.map(
            (job) =>
              html`<${Result}
                key=${job.id}
                job=${job}
                onKeep=${setKeeping}
                onDiscard=${act(discardGeneration)}
                onCancel=${act(cancelGeneration)}
                onView=${setViewing}
              />`,
          )}
        </ul>`
      }
      ${
        keeping &&
        html`<${KeepModal}
          key=${keeping.id}
          job=${keeping}
          onKeep=${keep}
          onClose=${() => setKeeping(null)}
        />`
      }
      ${
        viewing &&
        html`<${Modal}
          isOpen=${true}
          onClose=${() => setViewing(null)}
          title=${viewing.caption?.name || viewing.name}
          size="large"
        >
          <div class=${fullClass()}>
            <img
              src=${viewing.imageUrl}
              alt=${viewing.caption?.name || viewing.name}
            />
          </div>
        <//>`
      }
    </div>
  `
}
