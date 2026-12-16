// The GM's sound player: one looping music track and one looping brew (an
// ambient sound) at a time, each faded in and out with its own volume, and a
// duck switch that drops every sound to 20%.
// Sound plays in the GM's browser only; the player screen stays silent.
import { log } from '../../custom-ui/logger.mjs'
import { createStore, useStore } from '../workspace/store.mjs'

/** What the duck switch multiplies every channel's volume by. */
export const DUCK_LEVEL = 0.2

/** How long a fade in or out takes by default, in milliseconds. */
export const FADE_MS = 1500

/** How often a fade steps the volume, in milliseconds. */
export const FADE_STEP_MS = 50

/** Where volumes and the duck switch are remembered. */
export const SOUND_STORAGE_KEY = 'gmtools.sound'

/** The channels the player has: music, and a brew under it. */
export const CHANNELS = ['music', 'brew']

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
  try {
    const saved = JSON.parse(storage?.getItem(SOUND_STORAGE_KEY) ?? 'null')
    const volume = {}
    for (const channel of CHANNELS) {
      volume[channel] =
        typeof saved?.volume?.[channel] === 'number'
          ? clamp01(saved.volume[channel])
          : DEFAULT_VOLUME
    }
    return { volume, ducked: saved?.ducked === true }
  } catch {
    return {
      volume: Object.fromEntries(CHANNELS.map((c) => [c, DEFAULT_VOLUME])),
      ducked: false,
    }
  }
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
    music: null,
    brew: null,
    volume: settings.volume,
    ducked: settings.ducked,
    error: null,
  })

  /** Per channel: the element playing now, and its fade timer. */
  const current = Object.fromEntries(CHANNELS.map((c) => [c, null]))

  function update(patch) {
    state.value = { ...state.value, ...patch }
  }

  function saveSettings() {
    try {
      storage?.setItem(
        SOUND_STORAGE_KEY,
        JSON.stringify({
          volume: state.value.volume,
          ducked: state.value.ducked,
        }),
      )
    } catch {
      // Private mode or a full store: the settings just are not remembered.
    }
  }

  /** The volume a channel plays at now, ducking included. */
  function levelOf(channel) {
    const volume = state.value.volume[channel] ?? DEFAULT_VOLUME
    return state.value.ducked ? volume * DUCK_LEVEL : volume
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
   * @param {string} [channel]
   */
  function play(track, channel = 'music') {
    if (!track?.path) return
    const playing = current[channel]
    if (playing && playing.path === track.path) return
    if (playing) fadeOut(playing)
    const audio = createAudio()
    audio.loop = true
    audio.volume = 0
    audio.src = audioUrl(track.path)
    const entry = { path: track.path, audio, timer: null }
    current[channel] = entry
    update({
      [channel]: { path: track.path, label: track.label || track.path },
      error: null,
    })
    fade(entry, levelOf(channel), fadeMs)
    Promise.resolve(audio.play?.()).catch((error) => {
      if (current[channel] !== entry) return
      log('sound', 'warn', `Could not play ${track.path}: ${error?.message}`)
      clearInterval(entry.timer)
      current[channel] = null
      update({
        [channel]: null,
        error:
          error?.name === 'NotAllowedError'
            ? 'The browser blocked playback. Click the page, then play again.'
            : `Could not play ${track.label || track.path}.`,
      })
    })
  }

  /** Fades a channel out and stops it. */
  function stop(channel = 'music') {
    const playing = current[channel]
    if (!playing) return
    current[channel] = null
    fadeOut(playing)
    update({ [channel]: null })
  }

  /** Sets a channel's volume (0 to 1); a playing track follows at once. */
  function setVolume(channel, volume) {
    if (!CHANNELS.includes(channel)) return
    update({ volume: { ...state.value.volume, [channel]: clamp01(volume) } })
    saveSettings()
    const playing = current[channel]
    if (playing) fade(playing, levelOf(channel), 0)
  }

  /** Drops every channel to `DUCK_LEVEL` of its volume, or brings it back. */
  function setDucked(ducked) {
    update({ ducked: ducked === true })
    saveSettings()
    for (const channel of CHANNELS) {
      const playing = current[channel]
      if (playing) fade(playing, levelOf(channel), fadeMs)
    }
  }

  return { state, play, stop, setVolume, setDucked }
}

/** The page's one sound player. */
export const soundPlayer = createSoundPlayer()

/** Re-renders the calling component when the player's state changes. */
export function useSoundState(player = soundPlayer) {
  return useStore(player.state)
}
