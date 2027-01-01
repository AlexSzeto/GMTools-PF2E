/**
 * Config v2 → v3: the map editor's default shortcuts (Ctrl+Shift+1, 2 and 3
 * for the Tiles, Props and Labels layers), from config.default.json's
 * `shortcuts.menu`. A default is added only for an entry with no
 * combination, and only when no other entry has that combination already:
 * nothing set by hand is changed or taken over.
 */
import fs from 'node:fs'
import { log } from '../../../server/core/logger.mjs'
import { DEFAULT_CONFIG_PATH } from '../../../server/core/paths.mjs'

export const fromVersion = 2
export const toVersion = 3

/** The entries this version brings defaults for. */
export const NEW_ENTRIES = Object.freeze([
  'layer:tiles',
  'layer:props',
  'layer:labels',
])

/** config.default.json's menu shortcuts, or none. */
export function defaultMenuShortcuts(defaultsPath = DEFAULT_CONFIG_PATH) {
  const defaults = JSON.parse(fs.readFileSync(defaultsPath, 'utf8'))
  return defaults.shortcuts?.menu ?? {}
}

/**
 * @param {object} data - The config
 * @param {{ defaults?: Record<string, string> }} [options] - The default
 *   menu shortcuts (config.default.json's)
 */
export function migrate(data, { defaults = defaultMenuShortcuts() } = {}) {
  const menu = { ...(data.shortcuts?.menu ?? {}) }
  for (const entry of NEW_ENTRIES) {
    const combo = defaults[entry]
    if (!combo || menu[entry] !== undefined) continue
    const holder = Object.keys(menu).find((id) => menu[id] === combo)
    if (holder) {
      log(
        'migrate',
        'warn',
        `${combo} already opens ${holder}, so ${entry} gets no shortcut.`,
      )
      continue
    }
    menu[entry] = combo
  }
  data.shortcuts = { ...(data.shortcuts ?? {}), menu }
  return data
}
