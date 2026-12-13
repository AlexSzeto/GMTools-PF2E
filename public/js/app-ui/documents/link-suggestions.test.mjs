import { describe, expect, test } from 'vitest'
import {
  applyLinkSuggestion,
  findLinkSuggestions,
} from './link-suggestions.mjs'

const DOCS = [
  {
    path: 'npcs/iga.md',
    label: 'Iga',
    type: 'character',
    aliases: ['Old Iga'],
  },
  { path: 'npcs/brisa.md', label: 'Brisa', type: 'character', aliases: [] },
  {
    path: 'places/keep.md',
    label: 'Ash Keep',
    type: 'location',
    aliases: ['Keep'],
  },
  { path: 'places/ash.md', label: 'Ash', type: 'location', aliases: [] },
  { path: 'notes.md', label: 'Notes', type: null, aliases: [] },
  { path: 'a.md', label: 'Twin', type: 'item', aliases: [] },
  { path: 'b.md', label: 'Twin', type: 'item', aliases: [] },
]

const names = (text, from = 'sessions/one.md') =>
  findLinkSuggestions(text, DOCS, from).map((s) => [
    s.name,
    s.path,
    s.occurrences.length,
  ])

describe('findLinkSuggestions', () => {
  test('finds whole-word, case-sensitive names of typed documents', () => {
    expect(
      names('Brisa met Iga. Igathon and brisa do not count. Notes too.'),
    ).toEqual([
      ['Brisa', 'npcs/brisa.md', 1],
      ['Iga', 'npcs/iga.md', 1],
    ])
  })

  test('a longer name wins over a name inside it, aliases included', () => {
    expect(
      names('We rode to Ash Keep, then Old Iga showed us the Keep and Ash.'),
    ).toEqual([
      ['Ash Keep', 'places/keep.md', 1],
      ['Old Iga', 'npcs/iga.md', 1],
      ['Keep', 'places/keep.md', 1],
      ['Ash', 'places/ash.md', 1],
    ])
  })

  test('skips links, images, code, headings and front matter', () => {
    const text = [
      '---',
      'faction: Brisa',
      '---',
      '# Brisa',
      '',
      'See [Brisa](npcs/brisa.md) and ![Brisa](brisa.png).',
      '',
      'Run `Brisa` or https://example.com/Brisa.',
      '',
      '```',
      'Brisa',
      '```',
      '',
      'Then Brisa left.',
    ].join('\n')
    const [only] = findLinkSuggestions(text, DOCS, 'x.md')
    expect(only.name).toBe('Brisa')
    expect(only.occurrences).toEqual([
      {
        start: text.indexOf('Then Brisa') + 5,
        end: text.indexOf('Then Brisa') + 10,
        line: 'Then Brisa left.',
      },
    ])
  })

  test("leaves out the edited document's own names and names shared by two documents", () => {
    expect(names('Iga and Old Iga met the Twin.', 'npcs/iga.md')).toEqual([])
  })

  test('one suggestion per name with every place it occurs', () => {
    const [s] = findLinkSuggestions('Iga.\nLater, Iga again.', DOCS, 'x.md')
    expect(s.occurrences.map((o) => o.line)).toEqual([
      'Iga.',
      'Later, Iga again.',
    ])
  })
})

describe('applyLinkSuggestion', () => {
  const text = 'Brisa met Iga.\n\nIga smiled.\n'
  const [iga] = findLinkSuggestions(text, DOCS, 'sessions/one.md').filter(
    (s) => s.name === 'Iga',
  )

  test('links one occurrence relative to the edited document', () => {
    expect(applyLinkSuggestion(text, iga, 'sessions/one.md', 1)).toBe(
      'Brisa met Iga.\n\n[Iga](../npcs/iga.md) smiled.\n',
    )
  })

  test('links every occurrence and keeps the rest as it was', () => {
    expect(applyLinkSuggestion(text, iga, 'sessions/one.md', 'all')).toBe(
      'Brisa met [Iga](../npcs/iga.md).\n\n[Iga](../npcs/iga.md) smiled.\n',
    )
  })

  test('leaves the text alone when it moved', () => {
    expect(applyLinkSuggestion('Someone else.', iga, 'sessions/one.md')).toBe(
      'Someone else.',
    )
  })
})
