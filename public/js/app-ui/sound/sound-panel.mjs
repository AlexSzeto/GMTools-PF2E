// The Sound column: what is playing, with Stop, the music volume and the
// duck switch, then the campaign's music to filter and play.
import { html } from 'htm/preact'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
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
  inferMusicType,
  trackLabelFromName,
} from '../../shared/music-types.mjs'
import { PanelActions } from '../workspace/panel-actions.mjs'
import {
  MUSIC_TYPE_LABELS,
  announceSoundLibraryChange,
  fetchSoundLibrary,
  filterTracks,
  musicTarget,
  soundLibraryChanges,
  uploadTrack,
} from './sound-library.mjs'
import { MusicTypeSelect } from './music-type-select.mjs'
import { TrackDetailsModal } from './track-details-modal.mjs'
import { DUCK_LEVEL, soundPlayer, useSoundState } from './sound-player.mjs'

/** A track's second line: its type, then its tags, as plain text. */
export function trackDetail(track) {
  return [MUSIC_TYPE_LABELS[track.type], ...(track.tags ?? [])]
    .filter(Boolean)
    .join(' · ')
}

/** One channel's line: what plays on it, with Stop. */
function ChannelLine({ player, channel, heading, empty }) {
  const sound = useSoundState(player)
  const playing = sound[channel]
  return html`<${HorizontalEdgesLayout} data-now-playing=${channel}>
    <${VerticalLayout} gap="none">
      <${Caption}>${heading}<//>
      <${H3} data-now-playing-label=${channel}>${playing?.label ?? empty}<//>
    <//>
    <${Button}
      type="button"
      size="small"
      icon="stop"
      color="secondary"
      disabled=${!playing}
      title=${channel === 'brew' ? 'Stop the brew' : 'Stop the music'}
      onClick=${() => player.stop(channel)}
      >Stop<//
    >
  <//>`
}

/** A channel's volume slider, in percent. */
function VolumeSlider({ player, channel, label }) {
  const sound = useSoundState(player)
  return html`<${Slider}
    label=${label}
    minAllowed=${0}
    maxAllowed=${100}
    snap=${5}
    value=${Math.round((sound.volume[channel] ?? 0) * 100)}
    widthScale="full"
    size="small"
    data-volume=${channel}
    onChange=${(value) => player.setVolume(channel, value / 100)}
  />`
}

/**
 * What is playing on each channel with Stop, the music and brew volumes and
 * the duck switch.
 */
function NowPlaying({ player }) {
  const sound = useSoundState(player)
  return html`<${VerticalLayout} gap="small">
    <${ChannelLine}
      player=${player}
      channel="music"
      heading="Now playing"
      empty="Nothing playing"
    />
    <${ChannelLine}
      player=${player}
      channel="brew"
      heading="Brew"
      empty="No brew"
    />
    <${HorizontalLayout} gap="small" alignItems="center">
      <${VolumeSlider} player=${player} channel="music" label="Music volume" />
      <${VolumeSlider} player=${player} channel="brew" label="Brew volume" />
    <//>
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

/**
 * @param {{ links?: object, player?: object, path?: string|null,
 *   onSelect?: (path: string|null) => void }} props - `path` is the track
 *   whose details modal is open; `onSelect` hears each change of it
 */
export function SoundPanel({
  links = linkActions,
  player = soundPlayer,
  path = null,
  onSelect = () => {},
}) {
  const sound = useSoundState(player)
  const [tracks, setTracks] = useState(null)
  const [error, setError] = useState(null)
  const [text, setText] = useState('')
  const [type, setType] = useState('')

  // Load at first, and again when a track arrives from elsewhere, such as a
  // kept generation.
  const reload = () =>
    fetchSoundLibrary()
      .then((list) => {
        setTracks(list)
        setError(null)
        return list
      })
      .catch((err) => {
        setError(err.message)
        return null
      })

  const changes = useStore(soundLibraryChanges)
  useEffect(() => {
    reload()
  }, [changes])

  const [selected, setSelectedState] = useState(path)
  const setSelected = (next) => {
    setSelectedState(next)
    onSelect(next)
  }
  useEffect(() => {
    if (path) setSelectedState(path)
  }, [path])
  const current = tracks?.find((track) => track.path === selected) ?? null

  const saved = (entry) => {
    const before = tracks?.find((track) => track.path === entry.path)
    setTracks((list) =>
      list.map((track) => (track.path === entry.path ? entry : track)),
    )
    // A track that became a brew (or music) plays elsewhere from its links.
    if (before && before.kind !== entry.kind) announceSoundLibraryChange()
  }

  // Upload opens the file browser at once. The chosen file is uploaded
  // straight away with a label and type guessed from its name, then its
  // details modal opens.
  const fileInput = useRef(null)
  const [uploading, setUploading] = useState(false)
  const upload = async (file) => {
    if (!file) return
    setUploading(true)
    setError(null)
    try {
      const entry = await uploadTrack(file, {
        label: trackLabelFromName(file.name.replace(/\.[^.]+$/, '')),
        type: inferMusicType(file.name, []),
      })
      setText('')
      setType('')
      await reload()
      setSelected(entry.path)
      announceSoundLibraryChange()
    } catch (err) {
      setError(err.message)
    } finally {
      setUploading(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  const music = useMemo(
    () => (tracks ?? []).filter((track) => track.kind === 'music'),
    [tracks],
  )
  const shown = useMemo(
    () => filterTracks(music, { text, type }),
    [music, text, type],
  )
  const brews = useMemo(
    () => (tracks ?? []).filter((track) => track.kind === 'ambience'),
    [tracks],
  )
  // The type filter is for music only; brews have no type.
  const shownBrews = useMemo(() => filterTracks(brews, { text }), [brews, text])

  const play = (track) =>
    player.play(
      { path: track.path, label: track.label },
      track.kind === 'ambience' ? 'brew' : 'music',
    )

  /** A row of the music or brew list. */
  const row = (track, channel) => {
    const playing = sound[channel]?.path === track.path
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
  }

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
    <${PanelActions} label="Sound library actions">
      <input
        ref=${fileInput}
        type="file"
        accept="audio/*"
        hidden
        data-upload-file
        onChange=${(e) => upload(e.target.files?.[0])}
      />
      <${Button}
        type="button"
        size="small"
        icon="arrow-out-up-square-half"
        color="secondary"
        loading=${uploading}
        onClick=${() => fileInput.current?.click()}
        >Upload<//
      >
    <//>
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
      html`<${Caption}>This campaign has no music yet. Upload some.<//>`
    }
    ${
      music.length > 0 &&
      shown.length === 0 &&
      html`<${Caption}>No track matches.<//>`
    }
    ${
      shown.length > 0 &&
      html`<${ResultList} label="Music" rows=${8}>
        ${shown.map((track) => row(track, 'music'))}
      <//>`
    }
    ${
      tracks !== null &&
      html`<${VerticalLayout} gap="small" data-brews>
        <${H3} id="sound-panel-brews" style=${{ margin: 0 }}>Brews<//>
        ${
          brews.length === 0
            ? html`<${Caption}
                >No brews yet. Make a track a brew in its details.<//
              >`
            : shownBrews.length === 0
              ? html`<${Caption}>No brew matches.<//>`
              : html`<${ResultList} label="Brews" rows=${5}>
                  ${shownBrews.map((track) => row(track, 'brew'))}
                <//>`
        }
      <//>`
    }
    ${
      current &&
      html`<${TrackDetailsModal}
        key=${current.path}
        track=${current}
        onPlay=${play}
        onSaved=${saved}
        onClose=${() => setSelected(null)}
      />`
    }
  <//>`
}
