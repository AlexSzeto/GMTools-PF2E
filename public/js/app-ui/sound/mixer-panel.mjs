// The Mixer: the live sound controls. One channel row for music and one for
// ambience (the brew channel); each shows what it plays, its volume, an open
// button that picks a track from the Sound panel in a modal, and Play/Stop.
// The duck switch sits under them.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Slider } from '../../custom-ui/io/slider.mjs'
import { ToggleSwitch } from '../../custom-ui/io/toggle-switch.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, H3, VerticalLayout } from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { useStore } from '../workspace/store.mjs'
import { loadSoundIndex, soundIndex } from './sound-index.mjs'
import { KIND_LABELS } from './sound-library.mjs'
import { trackDetail } from './sound-panel.mjs'
import { DUCK_LEVEL, soundPlayer, useSoundState } from './sound-player.mjs'

/** The two channel rows, top to bottom. */
export const MIXER_CHANNELS = [
  { channel: 'music', kind: 'music', empty: 'Nothing playing' },
  { channel: 'brew', kind: 'ambience', empty: 'No ambience' },
]

function rowClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.tiny.gap};
    padding: ${theme.spacing.small.padding};
    border-radius: ${theme.border.radius.small};
    background: ${theme.colors.background.secondary};
    & h3 {
      margin: 0;
    }
    & .controls {
      display: flex;
      align-items: flex-end;
      gap: ${theme.spacing.small.gap};
    }
    & .controls > :first-child {
      flex: 1;
      min-width: 0;
    }
  `
}

/**
 * One channel: row 1 the track's name, row 2 "Type · Category", row 3 the
 * volume, the open button and Play/Stop.
 *
 * @param {{ player: object, channel: 'music'|'brew', kind: string,
 *   empty: string, onOpen: () => void }} props
 */
export function SoundChannel({ player, channel, kind, empty, onOpen }) {
  const sound = useSoundState(player)
  const index = useStore(soundIndex)
  // What plays now, else the last track this channel played, so Play can
  // start it again after a Stop.
  const [last, setLast] = useState(null)
  const playing = sound[channel]
  useEffect(() => {
    if (playing) setLast(playing)
  }, [playing?.path])
  const shown = playing ?? last
  const track = shown ? index?.get(shown.path) : null
  const detail = track ? trackDetail(track) : KIND_LABELS[kind]
  const typeName = KIND_LABELS[kind]
  const theme = currentTheme.value
  return html`<section
    class=${rowClass(theme)}
    aria-label=${`${typeName} channel`}
    data-mixer-channel=${channel}
  >
    <${H3} data-mixer-name=${channel}>${shown?.label ?? empty}<//>
    <${Caption} style=${{ margin: 0 }} data-mixer-detail=${channel}
      >${detail}<//
    >
    <div class="controls">
      <${Slider}
        label=${`${typeName} volume`}
        minAllowed=${0}
        maxAllowed=${100}
        snap=${5}
        value=${Math.round((sound.volume[channel] ?? 0) * 100)}
        widthScale="full"
        size="small"
        data-volume=${channel}
        onChange=${(value) => player.setVolume(channel, value / 100)}
      />
      <${Button}
        type="button"
        size="small"
        icon="folder"
        color="secondary"
        aria-label=${`Choose ${typeName.toLowerCase()}`}
        title=${`Choose ${typeName.toLowerCase()} from the Sound library`}
        onClick=${onOpen}
      />
      ${
        playing
          ? html`<${Button}
              type="button"
              size="small"
              icon="stop"
              color="secondary"
              title=${`Stop the ${typeName.toLowerCase()}`}
              onClick=${() => player.stop(channel)}
              >Stop<//
            >`
          : html`<${Button}
              type="button"
              size="small"
              icon="play"
              color="primary"
              disabled=${!shown}
              title=${shown ? `Play ${shown.label}` : 'Choose a track first'}
              onClick=${() => shown && player.play(shown, channel)}
              >Play<//
            >`
      }
    </div>
  </section>`
}

/**
 * @param {{ player?: object, onOpen?: (channel: 'music'|'brew') => void }} props
 *   `onOpen` opens the Sound panel to pick a track for a channel
 */
export function MixerPanel({ player = soundPlayer, onOpen = () => {} }) {
  const sound = useSoundState(player)
  // The library index names each channel's type and category.
  const index = useStore(soundIndex)
  useEffect(() => {
    if (!index) loadSoundIndex()
  }, [])
  return html`<${VerticalLayout} gap="small" data-mixer-panel>
    ${MIXER_CHANNELS.map(
      (row) =>
        html`<${SoundChannel}
          key=${row.channel}
          player=${player}
          ...${row}
          onOpen=${() => onOpen(row.channel)}
        />`,
    )}
    <${ToggleSwitch}
      id="sound-duck"
      size="small"
      label=${`Duck to ${Math.round(DUCK_LEVEL * 100)}%`}
      checked=${sound.ducked}
      onChange=${(e) => player.setDucked(e.target.checked)}
    />
    <${ErrorPanel} error=${sound.error} />
  <//>`
}
