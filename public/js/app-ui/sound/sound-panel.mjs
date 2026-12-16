// The Sound column: what is playing, with Stop, the music volume and the
// duck switch, then the campaign's music to filter and play.
import { html } from 'htm/preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { Slider } from '../../custom-ui/io/slider.mjs'
import { ToggleSwitch } from '../../custom-ui/io/toggle-switch.mjs'
import {
  Caption,
  H3,
  HorizontalEdgesLayout,
  HorizontalLayout,
  VerticalLayout,
} from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { ResultItem, ResultList } from '../result-list.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { useStore } from '../workspace/store.mjs'
import {
  MUSIC_TYPES,
  MUSIC_TYPE_LABELS,
  fetchSoundLibrary,
  filterTracks,
  musicTarget,
  soundLibraryChanges,
} from './sound-library.mjs'
import { DUCK_LEVEL, soundPlayer, useSoundState } from './sound-player.mjs'

/**
 * A dropdown of the music types. `value` '' is the first option: "All" in a
 * filter, "None" in a form.
 */
export function MusicTypeSelect({
  id,
  label,
  value,
  onChange,
  emptyLabel,
  widthScale = 'normal',
}) {
  return html`<${Select}
    label=${label}
    id=${id}
    size="small"
    widthScale=${widthScale}
    options=${[
      { label: emptyLabel, value: '' },
      ...MUSIC_TYPES.map((type) => ({
        label: MUSIC_TYPE_LABELS[type],
        value: type,
      })),
    ]}
    value=${value}
    onChange=${(e) => onChange(e.target.value)}
  />`
}

/** A track's second line: its type, then its tags, as plain text. */
export function trackDetail(track) {
  return [MUSIC_TYPE_LABELS[track.type], ...(track.tags ?? [])]
    .filter(Boolean)
    .join(' · ')
}

/** What is playing, Stop, the music volume and the duck switch. */
function NowPlaying({ player }) {
  const sound = useSoundState(player)
  const percent = Math.round((sound.volume.music ?? 0) * 100)
  return html`<${VerticalLayout} gap="small" data-now-playing>
    <${HorizontalEdgesLayout}>
      <${VerticalLayout} gap="none">
        <${Caption}>Now playing<//>
        <${H3} data-now-playing-label
          >${sound.music?.label ?? 'Nothing playing'}<//
        >
      <//>
      <${Button}
        type="button"
        size="small"
        icon="stop"
        color="secondary"
        disabled=${!sound.music}
        onClick=${() => player.stop('music')}
        >Stop<//
      >
    <//>
    <${HorizontalLayout} gap="small" alignItems="center">
      <${Slider}
        label="Music volume"
        minAllowed=${0}
        maxAllowed=${100}
        snap=${5}
        value=${percent}
        widthScale="full"
        size="small"
        onChange=${(value) => player.setVolume('music', value / 100)}
      />
      <${ToggleSwitch}
        id="sound-duck"
        size="small"
        label=${`Duck to ${Math.round(DUCK_LEVEL * 100)}%`}
        checked=${sound.ducked}
        onChange=${(e) => player.setDucked(e.target.checked)}
      />
    <//>
    <${ErrorPanel} error=${sound.error} />
  <//>`
}

/**
 * @param {{ links?: object, player?: object }} props
 */
export function SoundPanel({ links = linkActions, player = soundPlayer }) {
  const sound = useSoundState(player)
  const [tracks, setTracks] = useState(null)
  const [error, setError] = useState(null)
  const [text, setText] = useState('')
  const [type, setType] = useState('')

  // Load at first, and again when a track arrives from elsewhere, such as a
  // kept generation.
  const changes = useStore(soundLibraryChanges)
  useEffect(() => {
    fetchSoundLibrary()
      .then((list) => {
        setTracks(list)
        setError(null)
      })
      .catch((err) => setError(err.message))
  }, [changes])

  const music = useMemo(
    () => (tracks ?? []).filter((track) => track.kind === 'music'),
    [tracks],
  )
  const shown = useMemo(
    () => filterTracks(music, { text, type }),
    [music, text, type],
  )

  const play = (track) =>
    player.play({ path: track.path, label: track.label }, 'music')

  const menu = (event, track) => {
    event.preventDefault()
    event.stopPropagation()
    showContextMenu({
      x: event.clientX,
      y: event.clientY,
      items: links.getLinkActions(musicTarget(track.path)),
    })
  }

  return html`<${VerticalLayout} gap="medium" data-sound-panel>
    <${NowPlaying} player=${player} />
    <${HorizontalLayout} gap="small" alignItems="end">
      <${Input}
        label="Filter music"
        id="sound-panel-filter"
        widthScale="full"
        size="small"
        placeholder="label, path or tag"
        value=${text}
        onInput=${(e) => setText(e.target.value)}
      />
      <${MusicTypeSelect}
        id="sound-panel-type"
        label="Type"
        emptyLabel="All"
        value=${type}
        onChange=${setType}
      />
    <//>
    <${ErrorPanel} error=${error} />
    ${tracks === null && !error && html`<${Caption}>Loading music…<//>`}
    ${
      tracks !== null &&
      music.length === 0 &&
      html`<${Caption}>This campaign has no music yet.<//>`
    }
    ${
      music.length > 0 &&
      shown.length === 0 &&
      html`<${Caption}>No track matches.<//>`
    }
    ${
      shown.length > 0 &&
      html`<${ResultList} label="Music" rows=${8}>
        ${shown.map((track) => {
          const playing = sound.music?.path === track.path
          const detail = [playing ? 'playing' : '', trackDetail(track)]
            .filter(Boolean)
            .join(' · ')
          return html`<${ResultItem}
            key=${track.path}
            title=${track.path}
            detail=${detail || undefined}
            aria-current=${playing ? 'true' : undefined}
            data-track=${track.path}
            onClick=${() => play(track)}
            onContextMenu=${(event) => menu(event, track)}
            >${track.label}<//
          >`
        })}
      <//>`
    }
  <//>`
}
