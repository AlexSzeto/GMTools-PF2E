// Audio: the Audio panel (the library, the `sound` column view) and the Mixer
// (live playback) with their menu entries, the Select Audio modal, what music
// links do, and their actions.
import { html } from 'htm/preact'
import { trackLabelFromName } from '../../shared/music-types.mjs'
import { registerColumnView } from '../workspace/column-views.mjs'
import { registerLinkScheme } from '../workspace/link-schemes.mjs'
import { AudioLinkPreview } from './audio-link-preview.mjs'
import { createStore, useStore } from '../workspace/store.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { channelFor, soundIndexReady } from './sound-index.mjs'
import { MixerPanel } from './mixer-panel.mjs'
import { SoundPanel } from './sound-panel.mjs'
import { openGenerationColumn } from '../image-generation/index.mjs'
import { CHANNELS, channelLabel, soundPlayer } from './sound-player.mjs'

/** The Sound column's target: there is one library, so one column. */
export const SOUND_TARGET = Object.freeze({ kind: 'sound', path: 'audio' })

/** The Mixer's target: one mixer. */
export const MIXER_TARGET = Object.freeze({ kind: 'mixer', path: 'mixer' })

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
  return state.openFloating(SOUND_TARGET, { title: 'Audio' })
}

/**
 * Opens the Mixer floating over the columns, or focuses it where it is.
 *
 * @param {object} state - Workspace state
 */
export function openMixer(state) {
  return state.openFloating(MIXER_TARGET, { title: 'Mixer' })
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
 * The track an `audio:` link names: the path under `audio/` after the colon.
 *
 * @param {string} value - Decoded text after `audio:`
 */
export function audioSchemeTarget(value) {
  const path = value.replace(/^\/+/, '').replace(/^audio\//, '')
  return path ? { kind: 'music', path } : null
}

function SoundColumn({ links, state }) {
  const path = useStore(trackSelection)
  return html`<${SoundPanel}
    links=${links}
    state=${state}
    onGenerate=${() => openGenerationColumn(state, { subtype: 'exploration' })}
    path=${path}
    onSelect=${(next) => {
      trackSelection.value = next
    }}
  />`
}

/**
 * Registers the Sound column with its menu entry, what viewing a link to an
 * audio file does (plays it as music, or as a brew when the library says it
 * is one) and its actions.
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
      html`<${SoundColumn} links=${columnLinks ?? links} state=${state} />`,
    { title: 'Audio' },
  )
  state.registerMenuEntry({
    id: 'sound',
    label: 'Audio',
    icon: 'music',
    onClick: () => openSoundColumn(state),
  })

  // The Audio panel as a modal that picks a track for a Mixer channel.
  registry.registerPanel({
    id: 'sound-picker',
    title: 'Select Audio',
    kind: 'modal',
    icon: 'music',
    width: '640px',
    component: ({ channel = CHANNELS[0], close }) =>
      html`<${SoundPanel}
        links=${links}
        state=${state}
        autoFocus
        onPick=${(track) => {
          player.play({ path: track.path, label: track.label }, channel)
          close()
        }}
      />`,
  })

  registerColumnView(
    'mixer',
    () =>
      html`<${MixerPanel}
        player=${player}
        onOpen=${(channel) =>
          registry.openPanel(
            'sound-picker',
            {
              channel,
              title: 'Select Audio',
            },
            { key: channel },
          )}
      />`,
    { title: 'Mixer' },
  )
  state.registerMenuEntry({
    id: 'mixer',
    label: 'Mixer',
    icon: 'equalizer',
    onClick: () => openMixer(state),
  })

  // A link to an audio file plays on Channel 2 when the library lists the
  // file as an ambience, else on Channel 1.
  const playLink = async (target, title, channel) => {
    const index = await soundIndexReady()
    const text = typeof title === 'string' ? title.trim() : ''
    const label =
      text && text !== target.path
        ? text
        : (index.get(target.path)?.label ?? trackLabelFor(target.path))
    player.play(
      { path: target.path, label },
      channel ?? channelFor(target.path, index),
    )
  }

  links.registerViewer('music', (target, { title } = {}) =>
    playLink(target, title),
  )

  // One Play action per channel, so a new channel gets its own.
  for (const channel of CHANNELS) {
    links.registerLinkAction('music', {
      id: `play-channel-${channel}`,
      label: `Play in ${channelLabel(channel)}`,
      icon: 'play',
      run: (target) => playLink(target, undefined, channel),
    })
  }

  // `[Rain](audio:ambience/rain.ogg)` in a document is a music preview the
  // document's width, with the music link actions.
  registerLinkScheme('audio', audioSchemeTarget, {
    render: ({ token, target, links: model }) =>
      html`<${AudioLinkPreview}
        key=${token.key}
        target=${target}
        label=${token.text}
        links=${model}
      />`,
  })

  links.registerLinkAction('music', {
    id: 'edit-details',
    label: 'Edit details',
    icon: 'edit',
    run: (target) => openSoundColumn(state, target.path),
  })

  return { state, registry, links, player }
}
