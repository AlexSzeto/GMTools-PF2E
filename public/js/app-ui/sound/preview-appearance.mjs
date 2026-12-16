// How music previews look: config's `audio.previewBackgrounds`, loaded once
// from the server. Each audio type has a background colour for the light and
// the dark theme, and each music category a brightness percent for it.
import { log } from '../../custom-ui/logger.mjs'
import { createStore } from '../workspace/store.mjs'

/** Config's `audio` section once loaded, else null. */
export const previewAppearance = createStore(null)

let loading = null

/** Loads the appearance once; later calls reuse it. Failures leave it null. */
export function loadPreviewAppearance() {
  if (!loading) {
    if (typeof fetch !== 'function') return Promise.resolve(null)
    loading = Promise.resolve()
      .then(() => fetch('/api/audio/appearance'))
      .then((res) => (res.ok ? res.json() : null))
      .then((appearance) => {
        previewAppearance.value = appearance
        return appearance
      })
      .catch((error) => {
        log('sound', 'warn', `Could not load the audio look: ${error.message}`)
        return null
      })
  }
  return loading
}

/**
 * The background of a preview: the colour for its type in the theme's mode,
 * and the brightness for its category (100 when it has none).
 *
 * @param {object|null} appearance - Config's `audio` section
 * @param {'music'|'ambience'} kind
 * @param {string} [category] - A music type such as `combat`
 * @param {'light'|'dark'} [mode]
 * @returns {{ color: string|null, brightness: number }}
 */
export function previewBackground(
  appearance,
  kind,
  category = '',
  mode = 'dark',
) {
  const backgrounds = appearance?.previewBackgrounds
  const colors =
    backgrounds?.types?.[kind === 'ambience' ? 'ambience' : 'music']
  const color = colors?.[mode === 'light' ? 'light' : 'dark'] || null
  const percent = Number(backgrounds?.categoryBrightness?.[category])
  return {
    color,
    brightness:
      category && Number.isFinite(percent) && percent > 0 ? percent : 100,
  }
}
