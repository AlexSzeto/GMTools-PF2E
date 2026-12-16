// Sound: the Sound column with its menu entry, what music links do, and
// their actions.
import { html } from 'htm/preact'
import { trackLabelFromName } from '../../shared/music-types.mjs'
import { registerColumnView } from '../workspace/column-views.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { SoundPanel } from './sound-panel.mjs'
import { soundPlayer } from './sound-player.mjs'

/** The Sound column's target: there is one library, so one column. */
export const SOUND_TARGET = Object.freeze({ kind: 'sound', path: 'audio' })

/**
 * Opens the Sound column beside the documents, or focuses it.
 *
 * @param {object} state - Workspace state
 */
export function openSoundColumn(state) {
  return state.openColumn(SOUND_TARGET, { placement: 'beside', title: 'Sound' })
}

/**
 * A track's label for a link: the link text, or one made from the file name
 * when the link shows only its path.
 *
 * @param {string} path - Path under `audio/`
 * @param {string} [title] - The link's text
 */
export function trackLabelFor(path, title) {
  const text = typeof title === 'string' ? title.trim() : ''
  if (text && text !== path) return text
  const name = path
    .split('/')
    .pop()
    .replace(/\.[^.]+$/, '')
  return trackLabelFromName(name)
}

/**
 * Registers the Sound column with its menu entry, what viewing a music link
 * does (plays it) and its actions.
 *
 * @param {{ state?: object, registry?: object, links?: object, player?: object }} [deps]
 */
export function soundFor({
  state = workspace,
  registry = panels,
  links = linkActions,
  player = soundPlayer,
} = {}) {
  registerColumnView(
    'sound',
    ({ links: columnLinks }) =>
      html`<${SoundPanel} links=${columnLinks ?? links} player=${player} />`,
    { title: 'Sound' },
  )
  state.registerMenuEntry({
    id: 'sound',
    label: 'Sound',
    icon: 'music',
    onClick: () => openSoundColumn(state),
  })

  links.registerViewer('music', (target, { title } = {}) =>
    player.play({
      path: target.path,
      label: trackLabelFor(target.path, title),
    }),
  )

  links.registerLinkAction('music', {
    id: 'play',
    label: 'Play',
    icon: 'play',
    run: (target) =>
      player.play({ path: target.path, label: trackLabelFor(target.path) }),
  })

  links.registerLinkAction('music', {
    id: 'stop',
    label: 'Stop music',
    icon: 'stop',
    run: () => player.stop('music'),
  })

  return { state, registry, links, player }
}
