/**
 * GM data repository: the only module that reads or writes gm-data.json.
 */
import fs from 'fs'
import path from 'path'
import { GM_DATA_PATH } from '../../core/paths.mjs'
import { writeFileAtomic } from '../../core/safe-write.mjs'
import { getCurrentVersion } from '../../core/data-versions.mjs'
import { sanitizeGmData } from './sanitizer.mjs'

/**
 * @param {{ filePath?: string }} [options]
 */
export function createGmDataRepository({ filePath = GM_DATA_PATH } = {}) {
  /** @returns {Object} Sanitized GM data; defaults when the file is missing */
  function load() {
    if (!fs.existsSync(filePath)) return sanitizeGmData({})
    return sanitizeGmData(JSON.parse(fs.readFileSync(filePath, 'utf8')))
  }

  /** @param {Object} data - Full GM data to persist */
  function save(data) {
    const clean = sanitizeGmData(data)
    clean.version = getCurrentVersion('gm-data')
    fs.mkdirSync(path.dirname(filePath), { recursive: true })
    // A crash or a failing disk mid-write leaves the old file, not half of it.
    writeFileAtomic(filePath, JSON.stringify(clean, null, 2))
    return clean
  }

  return { load, save }
}
