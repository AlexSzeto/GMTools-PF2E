/**
 * Campaign request checks: the body that creates a document, the document
 * order, a campaign's name and description, and a `{ id }` choice.
 */
import fs from 'fs'
import path from 'path'
import { RESOURCE_DIR } from '../../core/paths.mjs'
import { validate } from '../../core/sanitizer.mjs'

const readSchema = (name) =>
  JSON.parse(fs.readFileSync(path.join(RESOURCE_DIR, 'schemas', name), 'utf8'))

export const newDocumentSchema = readSchema('new-document.schema.json')
export const documentOrderSchema = readSchema('document-order.schema.json')
export const campaignEntrySchema = readSchema('campaign-entry.schema.json')
export const selectIdSchema = readSchema('select-id.schema.json')

/** `{ error, details }` for a body that fails `schema`, or null. */
function problemsWith(schema, body, what) {
  const { valid, errors } = validate(body ?? {}, schema)
  if (valid) return null
  const detail = errors
    .map((e) => `${e.instancePath || 'body'} ${e.message}`)
    .join('; ')
  return { error: `Invalid ${what}: ${detail}`, details: errors }
}

/**
 * The problems with a new-document body, or null when it is valid.
 *
 * @param {*} body
 * @returns {{ error: string, details: object[] }|null}
 */
export function newDocumentProblems(body) {
  return problemsWith(newDocumentSchema, body, 'new document')
}

/** The problems with a document order body, or null when it is valid. */
export function documentOrderProblems(body) {
  return problemsWith(documentOrderSchema, body, 'document order')
}

/** The problems with a campaign's name and description, or null. */
export function campaignEntryProblems(body) {
  return problemsWith(campaignEntrySchema, body, 'campaign')
}

/** The problems with a `{ id }` body that picks the current one, or null. */
export function selectIdProblems(body) {
  return problemsWith(selectIdSchema, body, 'choice')
}
