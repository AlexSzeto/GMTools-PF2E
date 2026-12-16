/**
 * Configuration loader.
 * Reads config.json (creating it from config.default.json if absent)
 * and exposes the resulting object.
 */
import fs from 'fs'
import path from 'path'
import {
  CONFIG_PATH,
  DEFAULT_CONFIG_PATH,
  PROJECT_ROOT,
  RESOURCE_DIR,
} from './paths.mjs'
import { sanitize } from './sanitizer.mjs'
import { log } from './logger.mjs'

let _config = null

/**
 * Load (or reload) the configuration from disk.
 * @returns {Object} The parsed config object.
 */
export function loadConfig() {
  // Create config.json from default if it does not exist
  if (!fs.existsSync(CONFIG_PATH)) {
    if (fs.existsSync(DEFAULT_CONFIG_PATH)) {
      fs.copyFileSync(DEFAULT_CONFIG_PATH, CONFIG_PATH)
      log('config', 'info', 'Created config.json from config.default.json')
    } else {
      throw new Error('Neither config.json nor config.default.json found')
    }
  }

  const schemaPath = path.join(RESOURCE_DIR, 'schemas', 'config.schema.json')
  const configSchema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'))
  const parsed = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'))
  _config = sanitize(parsed, configSchema)
  return _config
}

/**
 * Return the already-loaded config, or throw if loadConfig() has not been
 * called yet.
 * @returns {Object}
 */
export function getConfig() {
  if (!_config) {
    throw new Error('Config not loaded – call loadConfig() first')
  }
  return _config
}

/**
 * Absolute campaigns root. A relative `campaignsRoot` is anchored at the
 * project root, so the default `campaigns` folder sits beside `server/`.
 * @param {{ campaignsRoot: string }} config
 * @returns {string}
 */
export function resolveCampaignsRoot(config) {
  return path.resolve(PROJECT_ROOT, config.campaignsRoot)
}

/**
 * Absolute rules library folder (`config.rules.rulesRoot`), anchored at the
 * project root like `campaignsRoot`.
 * @param {{ rules?: { rulesRoot?: string } }} config
 * @returns {string}
 */
export function resolveRulesRoot(config) {
  return path.resolve(PROJECT_ROOT, config.rules?.rulesRoot ?? 'rules')
}
