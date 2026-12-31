// The Mixer: the live sound controls. One row per channel of the sound player
// (Channel 1, 2, 3), each able to play any track: the track's name and
// "Type · Category" with icon buttons to their right (choose a track from the
// Audio panel in a modal, Play/Stop, Unload), then the channel's volume.
// The menu at the top right holds Stop All Playback. A track dragged from
// the Audio panel onto a channel plays there.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Slider } from '../../custom-ui/io/slider.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, H3, VerticalLayout } from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { dropAreaBorder } from '../workspace/drop-area.mjs'
import { HeaderActions, PanelMenuButton } from '../workspace/panel-actions.mjs'
import { useStore } from '../workspace/store.mjs'
import { isAudioDrag, readAudioDrag } from './audio-drag.mjs'
import { loadSoundIndex, soundIndex } from './sound-index.mjs'
import { trackDetail } from './sound-panel.mjs'
import {
  CHANNELS,
  channelLabel,
  soundPlayer,
  useSoundState,
} from './sound-player.mjs'

function rowClass(theme, dropping) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.tiny.gap};
    padding: ${theme.spacing.small.padding};
    border-radius: ${theme.border.radius.small};
    border: ${dropAreaBorder(theme, dropping)};
    background: ${theme.colors.background.secondary};
    & h3 {
      margin: 0;
    }
    & .track {
      display: flex;
      align-items: center;
      gap: ${theme.spacing.small.gap};
    }
    & .names {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.tiny.gap};
    }
    & .buttons {
      display: flex;
      align-items: center;
      gap: ${theme.spacing.small.gap};
    }
  `
}

/**
 * One channel: its track's name and "Type · Category" with the Choose,
 * Play/Stop and Unload buttons centred to their right, then its volume.
 *
 * @param {{ player: object, channel: string, onOpen: () => void }} props
 */
export function SoundChannel({ player, channel, onOpen }) {
  const sound = useSoundState(player)
  const index = useStore(soundIndex)
  // The loaded track stays after a Stop, so Play starts it again.
  const loaded = sound.channels[channel]
  const track = loaded ? index?.get(loaded.path) : null
  const detail = loaded ? (track ? trackDetail(track) : '') : 'Empty'
  const name = channelLabel(channel)
  const theme = currentTheme.value
  // A track dragged from the Audio panel plays here when dropped.
  const [dropping, setDropping] = useState(false)
  const onDragOver = (event) => {
    if (!isAudioDrag(event)) return
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
    if (!dropping) setDropping(true)
  }
  const onDragLeave = (event) => {
    if (event.currentTarget.contains(event.relatedTarget)) return
    setDropping(false)
  }
  const onDrop = (event) => {
    setDropping(false)
    if (!isAudioDrag(event)) return
    event.preventDefault()
    const dropped = readAudioDrag(event)
    if (!dropped) return
    const label =
      index?.get(dropped.path)?.label || dropped.label || dropped.path
    player.play({ path: dropped.path, label }, channel)
  }
  return html`<section
    class=${rowClass(theme, dropping)}
    aria-label=${name}
    data-mixer-channel=${channel}
    data-dropping=${dropping ? 'true' : undefined}
    ondragover=${onDragOver}
    ondragleave=${onDragLeave}
    ondrop=${onDrop}
  >
    <div class="track">
      <div class="names">
        <${H3} data-mixer-name=${channel}>${loaded?.label ?? name}<//>
        <${Caption} style=${{ margin: 0 }} data-mixer-detail=${channel}
          >${detail}<//
        >
      </div>
      <div class="buttons">
        <${Button}
          type="button"
          size="small"
          icon="folder"
          color="secondary"
          aria-label=${`choose audio for ${name}`}
          tooltip=${`choose audio for ${name}`}
          onClick=${onOpen}
        />
        ${
          loaded?.playing
            ? html`<${Button}
                type="button"
                size="small"
                icon="stop"
                color="secondary"
                aria-label=${`stop ${name}`}
                tooltip=${`stop ${loaded.label}`}
                onClick=${() => player.stop(channel)}
              />`
            : html`<${Button}
                type="button"
                size="small"
                icon="play"
                color="primary"
                disabled=${!loaded}
                aria-label=${`play ${name}`}
                tooltip=${loaded ? `play ${loaded.label}` : 'choose a track first'}
                onClick=${() => loaded && player.play(loaded, channel)}
              />`
        }
        <${Button}
          type="button"
          size="small"
          icon="list-x"
          color="secondary"
          disabled=${!loaded}
          aria-label=${`Unload ${name}`}
          tooltip="unload: stop and free the channel"
          onClick=${() => player.unload(channel)}
        />
      </div>
    </div>
    <${Slider}
      minAllowed=${0}
      maxAllowed=${100}
      snap=${5}
      value=${Math.round((sound.volume[channel] ?? 0) * 100)}
      widthScale="full"
      size="small"
      aria-label=${`${name} volume`}
      data-volume=${channel}
      onChange=${(value) => player.setVolume(channel, value / 100)}
    />
  </section>`
}

/**
 * @param {{ player?: object, onOpen?: (channel: string) => void }} props
 *   `onOpen` opens the Audio panel to pick a track for a channel
 */
export function MixerPanel({ player = soundPlayer, onOpen = () => {} }) {
  const sound = useSoundState(player)
  // The library index names each channel's type and category.
  const index = useStore(soundIndex)
  useEffect(() => {
    if (!index) loadSoundIndex()
  }, [])
  return html`<${VerticalLayout} gap="small" data-mixer-panel>
    <${HeaderActions} label="Mixer actions">
      <${PanelMenuButton}
        label="mixer actions"
        items=${[
          {
            id: 'stop-all',
            label: 'Stop All Playback',
            icon: 'stop',
            run: () => player.stopAll(),
          },
        ]}
        data-mixer-menu
      />
    <//>
    ${CHANNELS.map(
      (channel) =>
        html`<${SoundChannel}
          key=${channel}
          player=${player}
          channel=${channel}
          onOpen=${() => onOpen(channel)}
        />`,
    )}
    <${ErrorPanel} error=${sound.error} />
  <//>`
}
