/**
 * The campaign's `data.json`, read and written the way the libraries share
 * it: a write keeps the file's indentation and final newline, replaces the
 * file atomically, and refuses to overwrite a file it cannot read.
 */
import fs from 'fs'
import path from 'path'
import { log } from '../../core/logger.mjs'
import { writeFileAtomic } from '../../core/safe-write.mjs'
import { CampaignPathError } from './errors.mjs'

/**
 * The indentation a JSON text uses, so a rewrite keeps the file's look.
 * @param {string} text
 * @returns {string|number}
 */
function indentationOf(text) {
  const match = text.match(/\n([ \t]+)"/)
  return match ? match[1] : 2
}

/**
 * @param {{ getFolder: () => string }} campaign
 * @param {string} source - Log source and the name used in errors (`images`)
 */
export function createCampaignDataFile(campaign, source) {
  function dataPath() {
    return path.join(campaign.getFolder(), 'data.json')
  }

  /**
   * The campaign's data.json and how it was written.
   * @param {{ forWrite?: boolean }} [options] - A write refuses an unreadable
   *   file rather than replacing it.
   */
  function read({ forWrite = false } = {}) {
    const file = dataPath()
    if (!fs.existsSync(file)) return { data: {}, indent: 2, newline: '\n' }
    const text = fs.readFileSync(file, 'utf8')
    try {
      const data = JSON.parse(text)
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('not a JSON object')
      }
      return {
        data,
        indent: indentationOf(text),
        newline: text.endsWith('\n') ? '\n' : '',
      }
    } catch (error) {
      if (forWrite) {
        throw new CampaignPathError(
          `The campaign's data.json cannot be read (${error.message}), so ${source} details were not saved`,
          500,
        )
      }
      log(source, 'warn', `Unreadable data.json: ${error.message}`)
      return { data: {}, indent: 2, newline: '\n' }
    }
  }

  /** Writes what `read({ forWrite: true })` returned, changed. */
  function write({ data, indent, newline }) {
    writeFileAtomic(dataPath(), JSON.stringify(data, null, indent) + newline)
  }

  return { read, write }
}
