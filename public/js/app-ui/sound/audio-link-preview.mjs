// An `audio:` link in a document, drawn as a music preview the document's
// full width: the link text above it (a click plays the track on its usual
// channel), and the music link actions (Play in Channel N, Edit details) on
// a right-click anywhere on it.
import { html } from 'htm/preact'
import { useEffect } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { useStore } from '../workspace/store.mjs'
import { WorkspaceLink } from '../workspace/workspace-link.mjs'
import { MusicPreview } from './music-preview.mjs'
import { loadSoundIndex, soundIndex } from './sound-index.mjs'
import { trackTypeAndCategory } from './sound-library.mjs'
import { audioUrl } from './sound-player.mjs'

function linkClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.tiny.gap};
    width: 100%;
    margin: ${theme.spacing.small.gap} 0;
    & .name {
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
  >
    <${WorkspaceLink} class="name" target=${target} title=${name} links=${links}
      >${name}<//
    >
    <${MusicPreview}
      fullWidth
      url=${audioUrl(target.path)}
      type=${type}
      category=${category}
      kind=${track?.kind ?? 'music'}
      musicType=${track?.type ?? ''}
      name=${name}
    />
  </span>`
}
