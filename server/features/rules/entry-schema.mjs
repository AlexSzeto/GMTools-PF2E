/**
 * The rules entry schema (`server/resource/schemas/rules-entry.schema.json`),
 * compiled once. Used by the importer before it writes, by the library when
 * it loads a file, and by the card store when it saves a card.
 */
import fs from 'fs'
import path from 'path'
import Ajv from 'ajv'
import { RESOURCE_DIR } from '../../core/paths.mjs'

const schemaFile = path.join(RESOURCE_DIR, 'schemas', 'rules-entry.schema.json')
export const ENTRY_SCHEMA = JSON.parse(fs.readFileSync(schemaFile, 'utf8'))

const ajv = new Ajv({ allErrors: true, allowUnionTypes: true })
const check = ajv.compile(ENTRY_SCHEMA)

/**
 * @param {unknown} entry
 * @returns {string[]} What is wrong, as short readable lines (empty when valid)
 */
export function validateEntry(entry) {
  if (check(entry)) return []
  return (check.errors ?? []).map((error) => {
    const at = error.instancePath
      ? error.instancePath.slice(1).replace(/\//g, '.')
      : 'entry'
    return `${at} ${error.message}`
  })
}
