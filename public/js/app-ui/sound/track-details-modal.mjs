// A track's properties, in a modal laid out like Image properties: the music
// preview where the picture would be, then its Name, Type (music or
// ambience), Category (the music type) and Tags, each saved as it is changed,
// and Delete at the bottom right.
import { html } from 'htm/preact'
import { useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { showDialog } from '../../custom-ui/overlays/dialog.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { PromptSection } from '../media-prompt.mjs'
import { parseTags } from '../images/image-library.mjs'
import { MusicPreview } from './music-preview.mjs'
import { audioUrl } from './sound-player.mjs'
import {
  KIND_LABELS,
  deleteTrack,
  saveTrackDetails,
  trackTypeAndCategory,
} from './sound-library.mjs'
import { MusicTypeSelect } from './music-type-select.mjs'

/**
 * Asks before a track is deleted; true when Delete is chosen. The details
 * modal's Delete and the Audio list's right-click Delete ask the same.
 *
 * @param {{ path: string, label?: string }} track
 */
export async function confirmTrackDelete(track) {
  const choice = await showDialog(
    `Delete ${track.label || track.path}? It leaves the library, and its file moves to the campaign's deleted/audio folder.`,
    'Delete Track',
    ['Delete', 'Cancel'],
  )
  return choice === 'Delete'
}

/** The Type choices: music, or ambience (a brew). */
const KIND_OPTIONS = [
  { label: KIND_LABELS.music, value: 'music' },
  { label: KIND_LABELS.ambience, value: 'ambience' },
]

/** The side of the preview, as large as Image properties' picture. */
const PREVIEW_SIZE = '180px'

function detailsClass(theme) {
  return css`
    display: flex;
    flex-wrap: wrap;
    gap: ${theme.spacing.medium.gap};
    & .fields {
      flex: 1;
      min-width: 220px;
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.small.gap};
    }
  `
}

function draftOf(track) {
  return {
    label: track?.label ?? '',
    kind: track?.kind === 'ambience' ? 'ambience' : 'music',
    type: track?.type ?? '',
    tags: (track?.tags ?? []).join(', '),
  }
}

function detailsOf(draft) {
  return {
    label: draft.label.trim(),
    kind: draft.kind,
    type: draft.kind === 'music' ? draft.type : '',
    tags: parseTags(draft.tags),
  }
}

function sameDetails(a, b) {
  return (
    !!a &&
    !!b &&
    a.label === b.label &&
    a.kind === b.kind &&
    a.type === b.type &&
    a.tags.join(',') === b.tags.join(',')
  )
}

/**
 * There is no Save button: a text field saves when it loses focus, the Type
 * and Category when one is picked, and any unsaved change when the modal
 * closes. Delete takes the track out of the library after a confirmation:
 * its file moves to the campaign's `deleted/audio/` folder. Key it by path so
 * each track starts fresh.
 *
 * @param {{ track: object, onSaved?: (entry: object) => void,
 *   onDeleted?: (path: string) => void, onClose: (track: object) => void }} props
 *   `onDeleted` hears the deleted track's path; the modal closes
 *   without calling `onClose`. `onClose` hears the track with its details as
 *   they stand on closing.
 */
export function TrackDetailsModal({
  track,
  onSaved = () => {},
  onDeleted = () => {},
  onClose,
}) {
  const [draft, setDraftState] = useState(() => draftOf(track))
  const [status, setStatus] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const saved = useRef(detailsOf(draftOf(track)))
  // The newest typing, read when a field loses focus or the modal closes,
  // so a save never sees an older render's draft.
  const latest = useRef(draft)
  const setDraft = (next) => {
    latest.current = next
    setDraftState(next)
  }

  const commit = async (next = latest.current) => {
    const details = detailsOf(next)
    if (!details.label) return setStatus({ error: 'A name is needed.' })
    if (sameDetails(details, saved.current)) return
    saved.current = details
    setStatus({ text: 'Saving…' })
    try {
      onSaved(await saveTrackDetails(track.path, details))
      setStatus({ text: 'Saved.' })
    } catch (err) {
      saved.current = null
      setStatus({ error: err.message })
    }
  }

  const close = () => {
    commit()
    const details = detailsOf(latest.current)
    onClose({ ...track, ...details, label: details.label || track.label })
  }

  const remove = async () => {
    if (!(await confirmTrackDelete(track))) return
    setDeleting(true)
    try {
      await deleteTrack(track.path)
      onDeleted(track.path)
    } catch (err) {
      setStatus({ error: err.message })
      setDeleting(false)
    }
  }

  const named = trackTypeAndCategory({ ...track, ...detailsOf(draft) })
  const theme = currentTheme.value

  return html`<${Modal}
    isOpen=${true}
    onClose=${close}
    title=${track.label || track.path}
    size="large"
  >
    <section
      class=${detailsClass(theme)}
      aria-label="Track details"
      data-track-details=${track.path}
    >
      <${MusicPreview}
        url=${audioUrl(track.path)}
        type=${named.type}
        category=${named.category}
        kind=${draft.kind}
        musicType=${draft.kind === 'music' ? draft.type : ''}
        name=${track.label}
        size=${PREVIEW_SIZE}
      />
      <div class="fields">
        <${Caption} style=${{ margin: 0 }}>${track.path}<//>
        <${Input}
          label="Name"
          id="sound-edit-label"
          widthScale="full"
          size="small"
          value=${draft.label}
          onInput=${(e) => setDraft({ ...draft, label: e.target.value })}
          onFocusOut=${() => commit()}
        />
        <${Select}
          id="sound-edit-kind"
          label="Type"
          size="small"
          widthScale="full"
          options=${KIND_OPTIONS}
          value=${draft.kind}
          onChange=${(e) => {
            const next = { ...draft, kind: e.target.value }
            setDraft(next)
            commit(next)
          }}
        />
        ${
          draft.kind === 'music' &&
          html`<${MusicTypeSelect}
            id="sound-edit-type"
            label="Category"
            emptyLabel="None"
            widthScale="full"
            value=${draft.type}
            onChange=${(type) => {
              const next = { ...draft, type }
              setDraft(next)
              commit(next)
            }}
          />`
        }
        <${Input}
          label="Tags (comma-separated)"
          id="sound-edit-tags"
          widthScale="full"
          size="small"
          placeholder="otari, night"
          value=${draft.tags}
          onInput=${(e) => setDraft({ ...draft, tags: e.target.value })}
          onFocusOut=${() => commit()}
        />
        ${status?.text && html`<${Caption} role="status">${status.text}<//>`}
        <${ErrorPanel} error=${status?.error} />
      </div>
    </section>
    <div style=${{ marginTop: theme.spacing.medium.gap }}>
      <${PromptSection} prompt=${track.prompt} />
    </div>
    <${HorizontalLayout}
      gap="small"
      justifyContent="flex-end"
      style=${{ marginTop: theme.spacing.medium.gap }}
    >
      <${Button}
        type="button"
        size="small"
        icon="trash"
        color="danger"
        loading=${deleting}
        onClick=${remove}
        >Delete<//
      >
    <//>
  <//>`
}
