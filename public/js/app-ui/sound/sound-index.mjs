// A cached view of the sound library, so a link to an audio file knows at
// once whether it is a brew (an ambience) or music.
import { log } from '../../custom-ui/logger.mjs'
import { createStore } from '../workspace/store.mjs'
import { fetchSoundLibrary, soundLibraryChanges } from './sound-library.mjs'
import { AMBIENCE_CHANNEL, MUSIC_CHANNEL } from './sound-player.mjs'

/** The library by path: `Map(path → track)`, or null before it loads. */
export const soundIndex = createStore(null)

let loading = null

/**
 * Loads the library into `soundIndex`, once at a time. A failed load leaves
 * an empty index, so every link plays as music.
 *
 * @returns {Promise<Map<string, object>>}
 */
export function loadSoundIndex() {
  if (!loading) {
    loading = fetchSoundLibrary()
      .then((tracks) => new Map(tracks.map((track) => [track.path, track])))
      .catch((error) => {
        log(
          'sound',
          'warn',
          `Could not load the sound library: ${error.message}`,
        )
        return new Map()
      })
      .then((map) => {
        soundIndex.value = map
        loading = null
        return map
      })
  }
  return loading
}

/** The loaded index, loading it first when it is not there yet. */
export async function soundIndexReady() {
  return soundIndex.value ?? loadSoundIndex()
}

/**
 * The channel a track plays on when nothing names one (a document link):
 * Channel 2 for an ambience, else Channel 1.
 *
 * @param {string} path - Path under `audio/`
 * @param {Map<string, object>|null} [index]
 */
export function channelFor(path, index = soundIndex.value) {
  return index?.get(path)?.kind === 'ambience'
    ? AMBIENCE_CHANNEL
    : MUSIC_CHANNEL
}

// A change to the library (an upload, a kind change, a kept generation)
// loads it again once something has used it.
soundLibraryChanges.subscribe(() => {
  if (soundIndex.value) loadSoundIndex()
})
