// A track's details, in a modal: label, kind (music or brew), music type
// and tags, each saved as it is changed, the way the image details modal
// saves.
import { html } from 'htm/preact'
import { useRef, useState } from 'preact/hooks'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import {
  Caption,
  HorizontalLayout,
  VerticalLayout,
} from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { parseTags } from '../images/image-library.mjs'
import { saveTrackDetails } from './sound-library.mjs'
import { MusicTypeSelect } from './music-type-select.mjs'

/** The Kind choices: music, or a brew (an ambience). */
const KIND_OPTIONS = [
  { label: 'Music', value: 'music' },
  { label: 'Brew', value: 'ambience' },
]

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
 * There is no Save button: a text field saves when it loses focus, the type
 * when one is picked, and any unsaved change when the modal closes. Key it by
 * path so each track starts fresh.
 *
 * @param {{ track: object, onPlay?: (track: object) => void,
 *   onSaved?: (entry: object) => void, onClose: () => void }} props
 */
export function TrackDetailsModal({
  track,
  onPlay = () => {},
  onSaved = () => {},
  onClose,
}) {
  const [draft, setDraftState] = useState(() => draftOf(track))
  const [status, setStatus] = useState(null)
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
    if (!details.label) return setStatus({ error: 'A label is needed.' })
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
    onClose()
  }

  return html`<${Modal}
    isOpen=${true}
    onClose=${close}
    title=${track.label || track.path}
    width="480px"
  >
    <${VerticalLayout}
      gap="small"
      aria-label="Track details"
      data-track-details=${track.path}
    >
      <${Caption}>${track.path}<//>
      <${Input}
        label="Label"
        id="sound-edit-label"
        widthScale="full"
        size="small"
        value=${draft.label}
        onInput=${(e) => setDraft({ ...draft, label: e.target.value })}
        onFocusOut=${() => commit()}
      />
      <${Select}
        id="sound-edit-kind"
        label="Kind"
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
          label="Type"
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
      <${HorizontalLayout} gap="small" justifyContent="flex-end">
        <${Button}
          type="button"
          size="small"
          icon="play"
          color="primary"
          onClick=${() => onPlay({ ...track, ...detailsOf(latest.current) })}
          >Play<//
        >
      <//>
    <//>
  <//>`
}
