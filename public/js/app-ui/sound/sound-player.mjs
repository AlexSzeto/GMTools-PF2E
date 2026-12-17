// The GM's sound player: numbered channels (Channel 1, 2, 3), each holding one
// looping track at a time with its own volume, faded in and out. Any track can
// play on any channel. A stopped channel keeps its track loaded until it is
// unloaded, so Play can start it again.
// Sound plays in the GM's browser only; the player screen stays silent.
import { log } from '../../custom-ui/logger.mjs'
import { createStore, useStore } from '../workspace/store.mjs'

/** How long a fade in or out takes by default, in milliseconds. */
export const FADE_MS = 1500

/** How often a fade steps the volume, in milliseconds. */
export const FADE_STEP_MS = 50

/** Where volumes are remembered. */
export const SOUND_STORAGE_KEY = 'gmtools.sound'

/** How many channels the player has. */
export const CHANNEL_COUNT = 3

/** The channel ids, `'1'` to `CHANNEL_COUNT`, top to bottom in the Mixer. */
export const CHANNELS = Array.from({ length: CHANNEL_COUNT }, (_, i) =>
  String(i + 1),
)

/** The channel music plays on when nothing names one (a document link). */
export const MUSIC_CHANNEL = '1'

/** The channel an ambience plays on when nothing names one. */
export const AMBIENCE_CHANNEL = '2'

/** What the GM calls a channel: "Channel 1". */
export function channelLabel(channel) {
  return `Channel ${channel}`
}

// Volumes saved before the channels were numbered: music, then the brew.
const LEGACY_CHANNELS = { music: MUSIC_CHANNEL, brew: AMBIENCE_CHANNEL }

const DEFAULT_VOLUME = 0.8

/** The URL a track under the campaign's `audio/` folder is served from. */
export function audioUrl(path) {
  return `/campaign-audio/${String(path)
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/')}`
}

function clamp01(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return 0
  return Math.min(1, Math.max(0, number))
}

function readSettings(storage) {
  const volume = Object.fromEntries(CHANNELS.map((c) => [c, DEFAULT_VOLUME]))
  try {
    const saved = JSON.parse(storage?.getItem(SOUND_STORAGE_KEY) ?? 'null')
    for (const [legacy, channel] of Object.entries(LEGACY_CHANNELS)) {
      if (typeof saved?.volume?.[legacy] === 'number') {
        volume[channel] = clamp01(saved.volume[legacy])
      }
    }
    for (const channel of CHANNELS) {
      if (typeof saved?.volume?.[channel] === 'number') {
        volume[channel] = clamp01(saved.volume[channel])
      }
    }
  } catch {
    // Unreadable settings: every channel starts at the default volume.
  }
  return { volume }
}

function defaultStorage() {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/**
 * Creates a sound player.
 *
 * @param {object} [options]
 * @param {() => HTMLAudioElement} [options.createAudio] - Makes an audio
 *   element; tests pass a fake
 * @param {number} [options.fadeMs] - Fade length
 * @param {Storage|null} [options.storage] - Where settings are remembered
 */
export function createSoundPlayer({
  createAudio = () => new Audio(),
  fadeMs = FADE_MS,
  storage = defaultStorage(),
} = {}) {
  const settings = readSettings(storage)
  const state = createStore({
    // Per channel: `{ path, label, playing }` while a track is loaded, else null.
    channels: Object.fromEntries(CHANNELS.map((c) => [c, null])),
    volume: settings.volume,
    error: null,
  })

  /** Per channel: the element playing now, and its fade timer. */
  const current = Object.fromEntries(CHANNELS.map((c) => [c, null]))

  function update(patch) {
    state.value = { ...state.value, ...patch }
  }

  function setChannel(channel, value) {
    update({ channels: { ...state.value.channels, [channel]: value } })
  }

  function saveSettings() {
    try {
      storage?.setItem(
        SOUND_STORAGE_KEY,
        JSON.stringify({ volume: state.value.volume }),
      )
    } catch {
      // Private mode or a full store: the settings just are not remembered.
    }
  }

  /** The volume a channel plays at now. */
  function levelOf(channel) {
    return state.value.volume[channel] ?? DEFAULT_VOLUME
  }

  /**
   * Steps `entry.audio.volume` to `to` over `ms`, then calls `done`. A new
   * fade on the same entry replaces the running one.
   */
  function fade(entry, to, ms, done) {
    clearInterval(entry.timer)
    const from = entry.audio.volume
    const steps = Math.max(1, Math.round(ms / FADE_STEP_MS))
    let step = 0
    if (ms <= 0) {
      entry.audio.volume = clamp01(to)
      done?.()
      return
    }
    entry.timer = setInterval(() => {
      step += 1
      entry.audio.volume = clamp01(from + ((to - from) * step) / steps)
      if (step >= steps) {
        clearInterval(entry.timer)
        entry.timer = null
        done?.()
      }
    }, FADE_STEP_MS)
  }

  /** Fades an entry out and stops it. */
  function fadeOut(entry) {
    fade(entry, 0, fadeMs, () => {
      entry.audio.pause()
      entry.audio.removeAttribute?.('src')
    })
  }

  /**
   * Plays a track looping on a channel, fading it in while the one before
   * fades out. Playing the track already playing does nothing.
   *
   * @param {{ path: string, label?: string }} track - Path under `audio/`
   * @param {string} [channel] - A channel id from `CHANNELS`
   */
  function play(track, channel = MUSIC_CHANNEL) {
    if (!track?.path || !CHANNELS.includes(channel)) return
    const playing = current[channel]
    if (playing && playing.path === track.path) return
    if (playing) fadeOut(playing)
    const audio = createAudio()
    audio.loop = true
    audio.volume = 0
    audio.src = audioUrl(track.path)
    const entry = { path: track.path, audio, timer: null }
    current[channel] = entry
    const loaded = {
      path: track.path,
      label: track.label || track.path,
      playing: true,
    }
    update({
      channels: { ...state.value.channels, [channel]: loaded },
      error: null,
    })
    fade(entry, levelOf(channel), fadeMs)
    Promise.resolve(audio.play?.()).catch((error) => {
      if (current[channel] !== entry) return
      log('sound', 'warn', `Could not play ${track.path}: ${error?.message}`)
      clearInterval(entry.timer)
      current[channel] = null
      update({
        channels: {
          ...state.value.channels,
          [channel]: { ...loaded, playing: false },
        },
        error:
          error?.name === 'NotAllowedError'
            ? 'The browser blocked playback. Click the page, then play again.'
            : `Could not play ${track.label || track.path}.`,
      })
    })
  }

  /** Fades a channel out and stops it; its track stays loaded. */
  function stop(channel = MUSIC_CHANNEL) {
    const playing = current[channel]
    if (!playing) return
    current[channel] = null
    fadeOut(playing)
    const loaded = state.value.channels[channel]
    setChannel(channel, loaded ? { ...loaded, playing: false } : null)
  }

  /** Stops a channel and frees it: nothing stays loaded. */
  function unload(channel) {
    if (!CHANNELS.includes(channel)) return
    stop(channel)
    setChannel(channel, null)
  }

  /** Stops every channel, keeping their tracks loaded. */
  function stopAll() {
    for (const channel of CHANNELS) stop(channel)
  }

  /** Sets a channel's volume (0 to 1); a playing track follows at once. */
  function setVolume(channel, volume) {
    if (!CHANNELS.includes(channel)) return
    update({ volume: { ...state.value.volume, [channel]: clamp01(volume) } })
    saveSettings()
    const playing = current[channel]
    if (playing) fade(playing, levelOf(channel), 0)
  }

  return { state, play, stop, unload, stopAll, setVolume }
}

/** The page's one sound player. */
export const soundPlayer = createSoundPlayer()

/** Re-renders the calling component when the player's state changes. */
export function useSoundState(player = soundPlayer) {
  return useStore(player.state)
}
