/**
 * Layout checks: a layout's contents (the gm-data layout schema), a new
 * layout, and a layout's name and scope.
 */
import fs from 'fs'
import path from 'path'
import { RESOURCE_DIR } from '../../core/paths.mjs'
import { validate } from '../../core/sanitizer.mjs'
import { validateGmDataProperty } from '../gm-data/sanitizer.mjs'

const readSchema = (name) =>
  JSON.parse(fs.readFileSync(path.join(RESOURCE_DIR, 'schemas', name), 'utf8'))

export const newLayoutSchema = readSchema('new-layout.schema.json')
export const layoutEntrySchema = readSchema('layout-entry.schema.json')
export const layoutOrderSchema = readSchema('layout-order.schema.json')

/** A layout request that cannot be done: `status` is its HTTP status. */
export class LayoutError extends Error {
  constructor(message, status = 400, details) {
    super(message)
    this.status = status
    this.details = details
  }
}

const describe = (errors, what) =>
  errors.map((e) => `${e.instancePath || what} ${e.message}`).join('; ')

/**
 * Checks a layout's contents.
 * @throws {LayoutError}
 */
export function checkLayout(layout) {
  const { valid, errors } = validateGmDataProperty('layout', layout)
  if (!valid) {
    throw new LayoutError(
      `Invalid layout: ${describe(errors, 'layout')}`,
      400,
      errors,
    )
  }
  return layout
}

function problemsWith(schema, body, what) {
  const { valid, errors } = validate(body ?? {}, schema)
  if (valid) return null
  return {
    error: `Invalid ${what}: ${describe(errors, 'body')}`,
    details: errors,
  }
}

/** The problems with a new layout body, or null. */
export function newLayoutProblems(body) {
  return problemsWith(newLayoutSchema, body, 'layout')
}

/** The problems with a layout's `{ name?, global? }`, or null. */
export function layoutEntryProblems(body) {
  return problemsWith(layoutEntrySchema, body, 'layout')
}

/** The problems with a layout order `{ global: [ids], session: [ids] }`, or null. */
export function layoutOrderProblems(body) {
  return problemsWith(layoutOrderSchema, body, 'layout order')
}
