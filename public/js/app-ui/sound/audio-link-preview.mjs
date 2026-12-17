// An `audio:` link in a document, drawn as a music preview the document's
// full width: the link text above it (a click plays the track on its usual
// channel), and the music link actions (Play in Channel N, Edit details) on
// a right-click anywhere on it. It drags like an Audio panel track (onto a
// Mixer channel), except from the preview's controls.
import { html } from 'htm/preact'
import { useEffect } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { useStore } from '../workspace/store.mjs'
import { WorkspaceLink } from '../workspace/workspace-link.mjs'
import { endAudioDrag, startAudioDrag } from './audio-drag.mjs'
import { MUSIC_PREVIEW_SIZE, MusicPreview } from './music-preview.mjs'
import { loadSoundIndex, soundIndex } from './sound-index.mjs'
import { trackTypeAndCategory } from './sound-library.mjs'
import { audioUrl } from './sound-player.mjs'

/**
 * The document preview's height: 96px plus the extra padding of its medium
 * step over the grid's small one, so its content has the same room.
 */
function documentPreviewSize(theme) {
  return `calc(${MUSIC_PREVIEW_SIZE} + 2 * (${theme.spacing.medium.padding} - ${theme.spacing.small.padding}))`
}

// The preview's play and loop buttons and its scrubber stay usable: a press
// on them does not start dragging the link.
const PREVIEW_CONTROLS = '.playback'

function holdControls(event) {
  event.currentTarget.draggable = !event.target.closest?.(PREVIEW_CONTROLS)
}

function linkClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.tiny.gap};
    width: 100%;
    margin: ${theme.spacing.small.gap} 0;
    /* The name reads as text, not as a link; a click still plays it. */
    & .name {
      border: none;
      background: none;
      padding: 0;
      font: inherit;
      color: inherit;
      cursor: pointer;
      align-self: flex-start;
      max-width: 100%;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      text-align: left;
    }
  `
}

/**
 * @param {Object} props
 * @param {{ kind: 'music', path: string }} props.target - The track
 * @param {string} [props.label] - The link text
 * @param {object} [props.links] - Link model (defaults to the app's)
 */
export function AudioLinkPreview({ target, label, links = linkActions }) {
  const index = useStore(soundIndex)
  useEffect(() => {
    if (!index) loadSoundIndex()
  }, [index])
  const track = index?.get(target.path)
  const name = label || track?.label || target.path
  const { type, category } = trackTypeAndCategory(track)
  const onContextMenu = (event) => {
    event.preventDefault()
    event.stopPropagation()
    showContextMenu({
      x: event.clientX,
      y: event.clientY,
      items: links.getLinkActions(target),
    })
  }
  return html`<span
    class=${linkClass(currentTheme.value)}
    data-audio-link=${target.path}
    onContextMenu=${onContextMenu}
    draggable="true"
    onPointerDown=${holdControls}
    onMouseDown=${holdControls}
    ondragstart=${(event) => {
      if (event.target.closest?.(PREVIEW_CONTROLS)) {
        event.preventDefault()
        return
      }
      startAudioDrag(event, { path: target.path, label: name })
    }}
    ondragend=${endAudioDrag}
  >
    <${WorkspaceLink}
      as="button"
      type="button"
      class="name"
      target=${target}
      title=${name}
      links=${links}
      >${name}<//
    >
    <${MusicPreview}
      fullWidth
      padding="medium"
      size=${documentPreviewSize(currentTheme.value)}
      url=${audioUrl(target.path)}
      type=${type}
      category=${category}
      kind=${track?.kind ?? 'music'}
      musicType=${track?.type ?? ''}
      name=${name}
    />
  </span>`
}
