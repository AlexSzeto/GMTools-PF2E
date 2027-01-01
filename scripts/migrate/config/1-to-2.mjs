/**
 * Config v1 → v2: add the filament palette (`filamentPalette`) from
 * config.default.json. A palette already in the config is kept as it is.
 */
import fs from 'node:fs'
import { DEFAULT_CONFIG_PATH } from '../../../server/core/paths.mjs'

export const fromVersion = 1
export const toVersion = 2

/** The palette config.default.json holds, or null when it has none. */
export function defaultPalette(defaultsPath = DEFAULT_CONFIG_PATH) {
  const defaults = JSON.parse(fs.readFileSync(defaultsPath, 'utf8'))
  return defaults.filamentPalette ?? null
}

/**
 * @param {object} data - The config
 * @param {{ palette?: object|null }} [options] - The palette to add (the default's)
 */
export function migrate(data, { palette = defaultPalette() } = {}) {
  if (data.filamentPalette === undefined && palette) {
    data.filamentPalette = palette
  }
  return data
}
