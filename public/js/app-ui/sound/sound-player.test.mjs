import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  CHANNELS,
  SOUND_STORAGE_KEY,
  audioUrl,
  channelLabel,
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
    player.setVolume('1', 0.5)
  })

  afterEach(() => vi.useRealTimers())

  test('there are three numbered channels', () => {
    expect(CHANNELS).toEqual(['1', '2', '3'])
    expect(channelLabel('3')).toBe('Channel 3')
    expect(Object.keys(player.state.value.channels)).toEqual(CHANNELS)
  })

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
    expect(player.state.value.channels['1']).toEqual({
      path: 'calm.ogg',
      label: 'Calm',
      playing: true,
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
    expect(player.state.value.channels['1'].label).toBe('Combat')
  })

  test('playing the track already playing does nothing', () => {
    player.play({ path: 'calm.ogg', label: 'Calm' })
    player.play({ path: 'calm.ogg', label: 'Calm' })
    expect(made).toHaveLength(1)
  })

  test('stop fades the track out and keeps it loaded', () => {
    player.play({ path: 'calm.ogg', label: 'Calm' })
    vi.advanceTimersByTime(1000)
    player.stop('1')
    expect(player.state.value.channels['1']).toEqual({
      path: 'calm.ogg',
      label: 'Calm',
      playing: false,
    })
    vi.advanceTimersByTime(500)
    expect(made[0].volume).toBeCloseTo(0.25)
    expect(made[0].pause).not.toHaveBeenCalled()
    vi.advanceTimersByTime(500)
    expect(made[0].pause).toHaveBeenCalled()
  })

  test('unload stops the channel and frees it', () => {
    player.play({ path: 'calm.ogg', label: 'Calm' }, '3')
    player.unload('3')
    expect(player.state.value.channels['3']).toBe(null)
    vi.advanceTimersByTime(1000)
    expect(made[0].pause).toHaveBeenCalled()
  })

  test('stopAll stops every channel', () => {
    player.play({ path: 'calm.ogg', label: 'Calm' }, '1')
    player.play({ path: 'rain.ogg', label: 'Rain' }, '2')
    player.stopAll()
    vi.advanceTimersByTime(1000)
    expect(made.every((audio) => audio.pause.mock.calls.length > 0)).toBe(true)
    expect(player.state.value.channels['1'].playing).toBe(false)
    expect(player.state.value.channels['2'].playing).toBe(false)
  })

  test('changing the volume moves a playing track at once', () => {
    player.play({ path: 'calm.ogg', label: 'Calm' })
    vi.advanceTimersByTime(1000)
    player.setVolume('1', 0.9)
    expect(made[0].volume).toBeCloseTo(0.9)
  })

  test('volumes survive a new player through storage', () => {
    player.setVolume('1', 0.3)
    player.setVolume('3', 0.6)
    expect(JSON.parse(storage.getItem(SOUND_STORAGE_KEY))).toEqual({
      volume: { 1: 0.3, 2: 0.8, 3: 0.6 },
    })
    const next = createSoundPlayer({ createAudio: fakeAudio, storage })
    expect(next.state.value.volume).toEqual({ 1: 0.3, 2: 0.8, 3: 0.6 })
  })

  test('volumes saved for music and the brew move to channels 1 and 2', () => {
    const old = memoryStorage()
    old.setItem(
      SOUND_STORAGE_KEY,
      JSON.stringify({ volume: { music: 0.4, brew: 0.2 }, ducked: true }),
    )
    const next = createSoundPlayer({ createAudio: fakeAudio, storage: old })
    expect(next.state.value.volume).toEqual({ 1: 0.4, 2: 0.2, 3: 0.8 })
  })

  test('channels play side by side, each at its own volume', () => {
    player.setVolume('2', 0.4)
    player.play({ path: 'calm.ogg', label: 'Calm' }, '1')
    player.play({ path: 'rain.ogg', label: 'Rain' }, '2')
    vi.advanceTimersByTime(1000)
    const [music, brew] = made
    expect(music.volume).toBeCloseTo(0.5)
    expect(brew.volume).toBeCloseTo(0.4)
    expect(brew.loop).toBe(true)

    // Stopping one leaves the other playing.
    player.stop('2')
    vi.advanceTimersByTime(1000)
    expect(brew.pause).toHaveBeenCalled()
    expect(music.pause).not.toHaveBeenCalled()
    expect(player.state.value.channels['1'].playing).toBe(true)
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
    expect(refused.state.value.channels['1'].playing).toBe(false)
  })
})
