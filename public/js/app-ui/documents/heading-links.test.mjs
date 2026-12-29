import { describe, test, expect } from 'vitest'
import { marked } from '../../custom-ui/layout/markdown/marked.esm.js'
import {
  headingSlug,
  headingSlugs,
  headingText,
  linkHeading,
} from './heading-links.mjs'

/** The first heading token of some markdown. */
const heading = (markdown) =>
  marked.lexer(markdown).find((token) => token.type === 'heading')

describe('headingSlug', () => {
  test('follows GitHub: lower case, punctuation dropped, each space a hyphen', () => {
    expect(headingSlug('Setup & Installation')).toBe('setup--installation')
    expect(headingSlug('What is this?')).toBe('what-is-this')
    expect(headingSlug('Step 1: Roll (twice), then add.')).toBe(
      'step-1-roll-twice-then-add',
    )
    expect(headingSlug('  snake_case and-hyphens  ')).toBe(
      'snake_case-and-hyphens',
    )
  })

  test('keeps letters and digits of any script', () => {
    expect(headingSlug('Café — Ünïcode 2.0!')).toBe('café--ünïcode-20')
  })
})

describe('headingText', () => {
  test('is the plain text of a heading, with link text and no markdown', () => {
    expect(headingText(heading('## Setup & Installation'))).toBe(
      'Setup & Installation',
    )
    expect(
      headingText(heading('## A [link](x.md) and **bold** `code` _em_')),
    ).toBe('A link and bold code em')
    expect(
      headingSlug(headingText(heading('## The [Old Mill](mill.md)'))),
    ).toBe('the-old-mill')
  })
})

describe('linkHeading', () => {
  test('is the decoded, lower-cased slug after #, or null', () => {
    expect(linkHeading('#setup--installation')).toBe('setup--installation')
    expect(linkHeading('./docs/setup.md#Setup--Installation')).toBe(
      'setup--installation',
    )
    expect(linkHeading('notes.md#caf%C3%A9')).toBe('café')
    expect(linkHeading('notes.md')).toBe(null)
    expect(linkHeading('notes.md#')).toBe(null)
    expect(linkHeading(undefined)).toBe(null)
  })
})

describe('headingSlugs', () => {
  test('numbers repeated headings in order, as GitHub does', () => {
    const root = document.createElement('div')
    root.innerHTML = `
      <h2 data-heading-slug="notes">Notes</h2>
      <h2 data-heading-slug="setup">Setup</h2>
      <h3 data-heading-slug="notes">Notes</h3>
      <div data-heading-slug="notes"><h4>Notes</h4></div>`
    expect(headingSlugs(root).map((h) => h.slug)).toEqual([
      'notes',
      'setup',
      'notes-1',
      'notes-2',
    ])
  })
})
