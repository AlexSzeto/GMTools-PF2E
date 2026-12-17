/**
 * Campaign request checks: the body that creates a document.
 */
import fs from 'fs'
import path from 'path'
import { RESOURCE_DIR } from '../../core/paths.mjs'
import { validate } from '../../core/sanitizer.mjs'

export const newDocumentSchema = JSON.parse(
  fs.readFileSync(
    path.join(RESOURCE_DIR, 'schemas', 'new-document.schema.json'),
    'utf8',
  ),
)

/**
 * The problems with a new-document body, or null when it is valid.
 *
 * @param {*} body
 * @returns {{ error: string, details: object[] }|null}
 */
export function newDocumentProblems(body) {
  const { valid, errors } = validate(body ?? {}, newDocumentSchema)
  if (valid) return null
  const detail = errors
    .map((e) => `${e.instancePath || 'document'} ${e.message}`)
    .join('; ')
  return { error: `Invalid new document: ${detail}`, details: errors }
}
