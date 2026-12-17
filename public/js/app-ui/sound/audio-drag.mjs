// Dragging a track from the Audio panel onto a Mixer channel or into a
// document.
import { audioMarkdown } from '../media-markdown.mjs'

/** Data type a dragged track carries; other drags are ignored. */
export const AUDIO_DRAG_TYPE = 'application/x-gmtools-audio'

// The track being dragged. A drag's data can only be read on drop, so this
// stands in when the browser keeps it from a drop zone.
let draggedTrack = null

/**
 * Starts dragging a library track.
 *
 * @param {DragEvent} event
 * @param {{ path: string, label?: string }} track
 */
export function startAudioDrag(event, track) {
  if (!event.dataTransfer) return
  const payload = { path: track.path, label: track.label }
  draggedTrack = payload
  event.dataTransfer.setData(AUDIO_DRAG_TYPE, JSON.stringify(payload))
  // As text it is the track's audio link, so a drop into the markdown editor
  // inserts it where it lands.
  event.dataTransfer.setData('text/plain', audioMarkdown(payload))
  event.dataTransfer.effectAllowed = 'copy'
}

/** Ends a track drag, dropped or not. */
export function endAudioDrag() {
  draggedTrack = null
}

/** Whether a drag carries a library track. */
export function isAudioDrag(event) {
  const types = event.dataTransfer?.types
  return Boolean(types && Array.from(types).includes(AUDIO_DRAG_TYPE))
}

/**
 * The dragged track, or null when the drag carries none.
 *
 * @param {DragEvent} event
 * @returns {{ path: string, label?: string }|null}
 */
export function readAudioDrag(event) {
  const raw = event.dataTransfer?.getData(AUDIO_DRAG_TYPE)
  if (!raw) return draggedTrack
  try {
    const track = JSON.parse(raw)
    return typeof track?.path === 'string' ? track : null
  } catch {
    return null
  }
}
