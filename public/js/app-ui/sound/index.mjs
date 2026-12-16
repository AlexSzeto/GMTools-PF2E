// Sound: the Sound column with its menu entry, what music links do, and
// their actions.
import { html } from 'htm/preact'
import { trackLabelFromName } from '../../shared/music-types.mjs'
import { registerColumnView } from '../workspace/column-views.mjs'
import { createStore, useStore } from '../workspace/store.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { SoundPanel } from './sound-panel.mjs'
import { soundPlayer } from './sound-player.mjs'

/** The Sound column's target: there is one library, so one column. */
export const SOUND_TARGET = Object.freeze({ kind: 'sound', path: 'audio' })

/** The track whose details the Sound column shows, so links can point it at one. */
export const trackSelection = createStore(null)

/**
 * Opens the Sound panel floating over the columns, as the other special
 * panels open, or focuses it where it is (docked or floating), with the
 * details of `path` open when one is given.
 *
 * @param {object} state - Workspace state
 * @param {string} [path] - Path under `audio/`
 */
export function openSoundColumn(state, path) {
  if (path) trackSelection.value = path
  return state.openFloating(SOUND_TARGET, { title: 'Sound' })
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

function SoundColumn({ links, player }) {
  const path = useStore(trackSelection)
  return html`<${SoundPanel}
    links=${links}
    player=${player}
    path=${path}
    onSelect=${(next) => {
      trackSelection.value = next
    }}
  />`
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
      html`<${SoundColumn} links=${columnLinks ?? links} player=${player} />`,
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

  links.registerLinkAction('music', {
    id: 'edit-details',
    label: 'Edit details',
    icon: 'edit',
    run: (target) => openSoundColumn(state, target.path),
  })

  return { state, registry, links, player }
}
