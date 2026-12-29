// The Generate Media column: a form that sends a prompt to AnyTale through
// the server, and the list of generations with their progress, results and
// Keep / Discard / Cancel. The Type (Image, Music or Ambience) and its
// Category pick what is made. Keep saves the image at once and opens its
// properties to name and tag it. Music and ambience use AnyTale's sound
// workflows; a finished track plays in the music preview where a picture
// would be, and Keep puts it in the sound library and opens its properties.
import { html } from 'htm/preact'
import { useContext, useEffect, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Checkbox } from '../../custom-ui/io/checkbox.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { Textarea } from '../../custom-ui/io/textarea.mjs'
import { CollapsiblePanel } from '../../custom-ui/layout/collapsible-panel.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, H2, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { IMAGE_THUMB_SIZE, ImageDetailsModal } from '../images/images-panel.mjs'
import { openImageSourcePreview } from '../images/image-preview-panel.mjs'
import {
  SUBTYPE_LABELS,
  announceLibraryChange,
  imageTarget,
} from '../images/image-library.mjs'
import { IMAGE_SUBTYPES } from '../../shared/image-subtypes.mjs'
import { MUSIC_TYPES } from '../../shared/music-types.mjs'
import {
  MUSIC_TYPE_LABELS,
  announceSoundLibraryChange,
} from '../sound/sound-library.mjs'
import { TrackDetailsModal } from '../sound/track-details-modal.mjs'
import { MusicPreview } from '../sound/music-preview.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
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
  workflowsForSubtype,
  writeGenerationMemory,
  BREW_SUBTYPE,
  isAudioSubtype,
} from './generation-api.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { anytaleReconnects, unreachableText } from './generation-settings.mjs'
import { useStore } from '../workspace/store.mjs'
import {
  TooltipContext,
  tooltipHandlers,
} from '../../custom-ui/overlays/tooltip.mjs'

/** The Type choices: what kind of media to make. */
export const MEDIA_TYPE_OPTIONS = [
  { label: 'Image', value: 'image' },
  { label: 'Music', value: 'music' },
  { label: 'Ambience', value: 'ambience' },
]

/** The Type a generation subtype belongs to: image, music or ambience. */
export function mediaTypeOf(subtype) {
  if (subtype === BREW_SUBTYPE) return 'ambience'
  return MUSIC_TYPES.includes(subtype) ? 'music' : 'image'
}

/**
 * The Category choices for a Type: any image or an image category, a music
 * type, or none for ambience.
 */
export function categoryOptionsFor(mediaType) {
  if (mediaType === 'music') {
    return MUSIC_TYPES.map((type) => ({
      label: MUSIC_TYPE_LABELS[type],
      value: type,
    }))
  }
  if (mediaType === 'ambience') return []
  return [
    { label: 'Any', value: '' },
    ...IMAGE_SUBTYPES.map((subtype) => ({
      label: SUBTYPE_LABELS[subtype],
      value: subtype,
    })),
  ]
}

/**
 * The generation subtype for a Type and Category: the image category ('' for
 * any), the music type (the first when none fits), or `brew`.
 */
export function subtypeFor(mediaType, category) {
  if (mediaType === 'ambience') return BREW_SUBTYPE
  if (mediaType === 'music') {
    return MUSIC_TYPES.includes(category) ? category : MUSIC_TYPES[0]
  }
  return IMAGE_SUBTYPES.includes(category) ? category : ''
}

/** A generation's media as the music preview's type line. */
function previewType(job) {
  return job.subtype === BREW_SUBTYPE ? 'Ambience' : 'Music'
}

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
      /* One line; a long name ends in an ellipsis. */
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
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
      gap: ${theme.spacing.small.gap};
    }
    & .result .side > .actions {
      margin-top: auto;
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
 * One generation: its name on top; under it the cropped picture once it is
 * ready, and beside the picture its status, the progress bar and the
 * actions, the status lined up with the picture's top.
 */
function Result({ job, keeping, onKeep, onDiscard, onCancel, onView }) {
  const tip = useContext(TooltipContext)
  const live = job.status === 'starting' || job.status === 'running'
  const name = job.caption?.name || job.name
  const audio = job.media === 'audio'
  return html`<li class="result" data-generation=${job.id}>
    <strong class="name" ...${tooltipHandlers(tip, job.prompt)}>${name}</strong>
    <div class="body">
      ${
        audio &&
        html`<div class="thumb">
          ${
            job.status === 'done' &&
            html`<${MusicPreview}
              url=${job.audioUrl}
              type=${previewType(job)}
              category=${MUSIC_TYPE_LABELS[job.subtype] ?? ''}
              kind=${job.subtype === BREW_SUBTYPE ? 'ambience' : 'music'}
              musicType=${job.subtype === BREW_SUBTYPE ? '' : job.subtype}
              name=${name}
              data-generation-audio
            />`
          }
        </div>`
      }
      ${
        !audio &&
        html`<div class="thumb">
          ${
            job.status === 'done' &&
            html`<img
              src=${job.imageUrl}
              alt=${name}
              ...${tooltipHandlers(
                tip,
                job.caption?.description || 'Click to view full size',
              )}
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
                      label: 'View Full Size',
                      icon: 'image',
                      run: () => onView(job),
                    },
                    {
                      id: 'keep',
                      label: 'Keep in Library',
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
        </div>`
      }
      <div class="side">
        <${Caption} style=${{ margin: 0 }} data-generation-status
          >${STATUS_TEXT[job.status] ?? STATUS_TEXT.starting}<//
        >
        ${
          job.status === 'failed'
            ? html`<${ErrorPanel}
                error=${job.error || 'The generation failed.'}
              />`
            : html`<${Progress} job=${job} />`
        }
        <${HorizontalLayout}
          className="actions"
          gap="small"
          justifyContent="flex-end"
        >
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
              icon=${audio ? 'music' : 'image-add'}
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
 *   subtype. `onKept` hears `{ image, context }` (or `{ track, context }`)
 *   once the details modal after a Keep closes, with the details as they
 *   stand then.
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
  // The Type: a helper's request sets it, or the GM picks it. An image
  // subtype only steers the workflow (the details modal after Keep asks
  // again); a music type makes music.
  const [subtype, setSubtypeState] = useState('')
  const [inputs, setInputs] = useState({})
  // The workflow's inputs beyond the prompt sit under Additional Options,
  // closed until the GM opens them.
  const [moreOpen, setMoreOpen] = useState(false)
  const [prompt, setPrompt] = useState('')
  const [context, setContext] = useState(null)
  const [jobs, setJobs] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [keeping, setKeeping] = useState(null)
  const [editing, setEditing] = useState(null)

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

  const setSubtype = (next) => {
    setSubtypeState(next)
    if (workflows) {
      const name = workflowForSubtype(workflows, next, workflow)
      if (name !== workflow) setWorkflow(name)
    }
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
      const name = workflowForSubtype(list, subtype, workflow)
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

  // Reconnect and a host switch in Settings ask AnyTale again.
  const reconnects = useStore(anytaleReconnects)
  const firstReconnect = useRef(reconnects)
  useEffect(() => {
    if (reconnects !== firstReconnect.current) connect()
  }, [reconnects])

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

  const shownWorkflows = workflowsForSubtype(workflows ?? [], subtype)
  const chosen = shownWorkflows.find((w) => w.name === workflow) ?? null
  const audio = isAudioSubtype(subtype)
  const brew = subtype === BREW_SUBTYPE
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

  // Keep saves the image (or track) in its library at once, with the
  // generation's name and subtype (or music type); the details modal then
  // names and tags it.
  const keep = async (job) => {
    if (keeping) return
    setKeeping(job.id)
    setError(null)
    try {
      const result = await keepGeneration(job.id, {})
      setJobs((list) => list.filter((j) => j.id !== job.id))
      if (result.track) announceSoundLibraryChange()
      else announceLibraryChange()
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

  const finishEditingTrack = (track) => {
    const result = { ...editing, track }
    setEditing(null)
    onKept(result)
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
      ${status === null && html`<${Caption}>Asking AnyTale for its workflows…<//>`}
      ${
        status &&
        !reachable &&
        html`<${ErrorPanel}
          data-generation-unreachable
          error=${`${unreachableText(status)} Reconnect or pick another AnyTale host in Settings.`}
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
          aria-label=${
            brew
              ? 'Generate a brew'
              : audio
                ? 'Generate music'
                : 'Generate an image'
          }
        >
          <${HorizontalLayout} gap="small" alignItems="end">
            <${Select}
              id="image-generation-type"
              label="Type"
              size="small"
              widthScale="full"
              options=${MEDIA_TYPE_OPTIONS}
              value=${mediaTypeOf(subtype)}
              onChange=${(e) =>
                setSubtype(
                  subtypeFor(
                    e.target.value,
                    // Keep the category when the Type does not change it.
                    mediaTypeOf(subtype) === e.target.value ? subtype : '',
                  ),
                )}
            />
            ${
              categoryOptionsFor(mediaTypeOf(subtype)).length > 0 &&
              html`<${Select}
                id="image-generation-category"
                label="Category"
                size="small"
                widthScale="full"
                options=${categoryOptionsFor(mediaTypeOf(subtype))}
                value=${subtype}
                onChange=${(e) =>
                  setSubtype(subtypeFor(mediaTypeOf(subtype), e.target.value))}
              />`
            }
          <//>
          ${
            shownWorkflows.length === 0
              ? html`<${Caption}
                  >AnyTale has no ${audio ? 'sound' : 'image'} workflows to
                  offer.<//
                >`
              : html`<${Select}
                  id="image-generation-workflow"
                  label="Workflow"
                  size="small"
                  widthScale="full"
                  options=${shownWorkflows.map((w) => ({
                    label: w.name,
                    value: w.name,
                  }))}
                  value=${workflow}
                  onChange=${(e) => setWorkflow(e.target.value)}
                />`
          }
          <${Textarea}
            label="Prompt"
            id="image-generation-prompt"
            widthScale="full"
            rows=${4}
            placeholder=${
              brew
                ? 'steady rain on a tavern roof, a fire crackling inside'
                : audio
                  ? 'tense strings and war drums for a duel on a burning bridge'
                  : 'a weathered half-orc priest in grey robes, lantern light'
            }
            value=${prompt}
            onInput=${(e) => setPrompt(e.target.value)}
            onKeyDown=${onKeyDown}
          />
          ${
            chosen?.extraInputs?.length > 0 &&
            html`<div data-additional-options>
              <${CollapsiblePanel}
                header="Additional Options"
                size="medium"
                expanded=${moreOpen}
                onExpand=${() => setMoreOpen((open) => !open)}
                content=${html`<div class="inputs">
                  ${chosen.extraInputs.map(
                    (input) =>
                      html`<${ExtraInput}
                        key=${input.id}
                        input=${input}
                        value=${inputs[input.id] ?? ''}
                        onChange=${(value) => setInput(input.id, value)}
                      />`,
                  )}
                </div>`}
              />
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
              tooltip="generate (Ctrl+Enter)"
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
        editing?.track &&
        html`<${TrackDetailsModal}
          key=${editing.track.path}
          track=${editing.track}
          onSaved=${announceSoundLibraryChange}
          onDeleted=${() => {
            setEditing(null)
            announceSoundLibraryChange()
          }}
          onClose=${finishEditingTrack}
        />`
      }
      ${
        editing?.image &&
        html`<${ImageDetailsModal}
          key=${editing.image.path}
          image=${editing.image}
          actions=${links
            .getLinkActions(imageTarget(editing.image.path))
            .filter((action) => action.id !== 'edit-details')}
          onSaved=${announceLibraryChange}
          onDeleted=${() => {
            setEditing(null)
            announceLibraryChange()
          }}
          onClose=${finishEditing}
        />`
      }
    </div>
  `
}
