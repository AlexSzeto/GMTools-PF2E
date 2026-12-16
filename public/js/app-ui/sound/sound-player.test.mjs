import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  DUCK_LEVEL,
  SOUND_STORAGE_KEY,
  audioUrl,
  createSoundPlayer,
} from './sound-player.mjs'

/** A stand-in for an audio element that records what is done to it. */
function fakeAudio({ refuse } = {}) {
  return {
    volume: 1,
    loop: false,
    src: '',
    paused: true,
    play: vi.fn(function () {
      if (refuse) return Promise.reject(refuse)
      this.paused = false
      return Promise.resolve()
    }),
    pause: vi.fn(function () {
      this.paused = true
    }),
    removeAttribute: vi.fn(),
  }
}

function memoryStorage() {
  const map = new Map()
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
  }
}

describe('sound player', () => {
  let made
  let storage
  let player

  beforeEach(() => {
    vi.useFakeTimers()
    made = []
    storage = memoryStorage()
    player = createSoundPlayer({
      createAudio: () => {
        const audio = fakeAudio()
        made.push(audio)
        return audio
      },
      fadeMs: 1000,
      storage,
    })
    player.setVolume('music', 0.5)
  })

  afterEach(() => vi.useRealTimers())

  test('audio URLs encode each path segment', () => {
    expect(audioUrl('night/boss dagon.ogg')).toBe(
      '/campaign-audio/night/boss%20dagon.ogg',
    )
  })

  test('play starts the track looping at 0 and fades it to the volume', () => {
    player.play({ path: 'calm.ogg', label: 'Calm' })
    const [audio] = made
    expect(audio.src).toBe('/campaign-audio/calm.ogg')
    expect(audio.loop).toBe(true)
    expect(audio.volume).toBe(0)
    expect(audio.play).toHaveBeenCalled()
    vi.advanceTimersByTime(500)
    expect(audio.volume).toBeCloseTo(0.25)
    vi.advanceTimersByTime(500)
    expect(audio.volume).toBeCloseTo(0.5)
    expect(player.state.value.music).toEqual({
      path: 'calm.ogg',
      label: 'Calm',
    })
  })

  test('a second track fades the first out and stops it', () => {
    player.play({ path: 'calm.ogg', label: 'Calm' })
    vi.advanceTimersByTime(1000)
    player.play({ path: 'combat.ogg', label: 'Combat' })
    const [first, second] = made
    vi.advanceTimersByTime(500)
    expect(first.volume).toBeCloseTo(0.25)
    expect(second.volume).toBeCloseTo(0.25)
    vi.advanceTimersByTime(500)
    expect(first.volume).toBe(0)
    expect(first.pause).toHaveBeenCalled()
    expect(second.pause).not.toHaveBeenCalled()
    expect(player.state.value.music.label).toBe('Combat')
  })

  test('playing the track already playing does nothing', () => {
    player.play({ path: 'calm.ogg', label: 'Calm' })
    player.play({ path: 'calm.ogg', label: 'Calm' })
    expect(made).toHaveLength(1)
  })

  test('stop fades the track out', () => {
    player.play({ path: 'calm.ogg', label: 'Calm' })
    vi.advanceTimersByTime(1000)
    player.stop()
    expect(player.state.value.music).toBe(null)
    vi.advanceTimersByTime(500)
    expect(made[0].volume).toBeCloseTo(0.25)
    expect(made[0].pause).not.toHaveBeenCalled()
    vi.advanceTimersByTime(500)
    expect(made[0].pause).toHaveBeenCalled()
  })

  test('ducking ramps to 20% of the volume and back', () => {
    player.play({ path: 'calm.ogg', label: 'Calm' })
    vi.advanceTimersByTime(1000)
    player.setDucked(true)
    vi.advanceTimersByTime(1000)
    expect(made[0].volume).toBeCloseTo(0.5 * DUCK_LEVEL)
    player.setDucked(false)
    vi.advanceTimersByTime(1000)
    expect(made[0].volume).toBeCloseTo(0.5)
  })

  test('a track started while ducked fades in to the ducked level', () => {
    player.setDucked(true)
    player.play({ path: 'calm.ogg', label: 'Calm' })
    vi.advanceTimersByTime(1000)
    expect(made[0].volume).toBeCloseTo(0.1)
  })

  test('changing the volume moves a playing track at once', () => {
    player.play({ path: 'calm.ogg', label: 'Calm' })
    vi.advanceTimersByTime(1000)
    player.setVolume('music', 0.9)
    expect(made[0].volume).toBeCloseTo(0.9)
  })

  test('volume and duck survive a new player through storage', () => {
    player.setVolume('music', 0.3)
    player.setVolume('brew', 0.6)
    player.setDucked(true)
    expect(JSON.parse(storage.getItem(SOUND_STORAGE_KEY))).toEqual({
      volume: { music: 0.3, brew: 0.6 },
      ducked: true,
    })
    const next = createSoundPlayer({ createAudio: fakeAudio, storage })
    expect(next.state.value.volume).toEqual({ music: 0.3, brew: 0.6 })
    expect(next.state.value.ducked).toBe(true)
  })

  test('a brew plays under the music on its own channel', () => {
    player.setVolume('brew', 0.4)
    player.play({ path: 'calm.ogg', label: 'Calm' })
    player.play({ path: 'rain.ogg', label: 'Rain' }, 'brew')
    vi.advanceTimersByTime(1000)
    const [music, brew] = made
    expect(music.volume).toBeCloseTo(0.5)
    expect(brew.volume).toBeCloseTo(0.4)
    expect(brew.loop).toBe(true)
    expect(player.state.value.brew).toEqual({ path: 'rain.ogg', label: 'Rain' })
    expect(player.state.value.music.label).toBe('Calm')

    // Ducking ramps both.
    player.setDucked(true)
    vi.advanceTimersByTime(1000)
    expect(music.volume).toBeCloseTo(0.5 * DUCK_LEVEL)
    expect(brew.volume).toBeCloseTo(0.4 * DUCK_LEVEL)

    // Stopping the brew leaves the music playing.
    player.stop('brew')
    vi.advanceTimersByTime(1000)
    expect(brew.pause).toHaveBeenCalled()
    expect(music.pause).not.toHaveBeenCalled()
    expect(player.state.value.brew).toBe(null)
    expect(player.state.value.music.label).toBe('Calm')
  })

  test('a play the browser refuses is reported', async () => {
    const refused = createSoundPlayer({
      createAudio: () =>
        fakeAudio({
          refuse: Object.assign(new Error('no'), { name: 'NotAllowedError' }),
        }),
      storage,
    })
    refused.play({ path: 'calm.ogg', label: 'Calm' })
    await vi.waitFor(() =>
      expect(refused.state.value.error).toMatch(/blocked playback/),
    )
    expect(refused.state.value.music).toBe(null)
  })
})
