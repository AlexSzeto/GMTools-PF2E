// Sound: what music links do, and their actions.
import { trackLabelFromName } from '../../shared/music-types.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { soundPlayer } from './sound-player.mjs'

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
 * Registers what viewing a music link does (plays it) and its actions.
 *
 * @param {{ state?: object, registry?: object, links?: object, player?: object }} [deps]
 */
export function soundFor({
  state = workspace,
  registry = panels,
  links = linkActions,
  player = soundPlayer,
} = {}) {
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
