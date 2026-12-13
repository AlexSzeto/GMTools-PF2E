import { describe, expect, test } from 'vitest'
import {
  formatValue,
  parseFrontMatter,
  setFrontMatterField,
} from './front-matter.mjs'

describe('parseFrontMatter', () => {
  test('reads flat fields, quotes and inline lists', () => {
    const text = [
      '---',
      'type: Character',
      'role: "Smith: master of the forge"',
      "faction: 'Iron Clan'",
      'aliases: [Old Ruk, "Ruk, the Elder"]',
      'level: 3 # a comment',
      '---',
      '# Ruk',
      '',
    ].join('\n')
    const { data, body } = parseFrontMatter(text)
    expect(data).toEqual({
      type: 'Character',
      role: 'Smith: master of the forge',
      faction: 'Iron Clan',
      aliases: ['Old Ruk', 'Ruk, the Elder'],
      level: '3',
    })
    expect(body).toBe('# Ruk\n')
  })

  test('reads block lists, CRLF and an empty block', () => {
    expect(
      parseFrontMatter(
        '---\r\naliases:\r\n  - Iga\r\n  - The Oily One\r\n---\r\nText',
      ).data,
    ).toEqual({ aliases: ['Iga', 'The Oily One'] })
    expect(parseFrontMatter('---\n---\nText')).toMatchObject({
      data: {},
      body: 'Text',
    })
  })

  test('no block means no data', () => {
    expect(parseFrontMatter('# Iga\n---\nnot front matter')).toEqual({
      data: {},
      body: '# Iga\n---\nnot front matter',
      block: '',
    })
  })
})

describe('setFrontMatterField', () => {
  test('creates a block at the top', () => {
    expect(setFrontMatterField('# Iga\n', 'type', 'character')).toBe(
      '---\ntype: character\n---\n# Iga\n',
    )
  })

  test('changes one line and keeps the others byte-identical', () => {
    const text =
      '---\ntype: location\nregion:   Uruzad   \n---\n# Keep\n\nBody\n'
    expect(setFrontMatterField(text, 'type', 'faction')).toBe(
      '---\ntype: faction\nregion:   Uruzad   \n---\n# Keep\n\nBody\n',
    )
  })

  test('adds a field at the end of the block', () => {
    expect(
      setFrontMatterField('---\ntype: item\n---\nX', 'aliases', ['A', 'B']),
    ).toBe('---\ntype: item\naliases: [A, B]\n---\nX')
  })

  test('removes a field and an emptied block', () => {
    expect(
      setFrontMatterField('---\ntype: item\nlevel: 2\n---\nX', 'type', null),
    ).toBe('---\nlevel: 2\n---\nX')
    expect(
      setFrontMatterField('---\ntype: item\n---\n# X\n', 'type', null),
    ).toBe('# X\n')
    expect(setFrontMatterField('# X\n', 'type', null)).toBe('# X\n')
  })

  test('replaces a block list', () => {
    expect(
      setFrontMatterField(
        '---\naliases:\n  - A\n  - B\ntype: x\n---\n',
        'aliases',
        ['C'],
      ),
    ).toBe('---\naliases: [C]\ntype: x\n---\n')
  })

  test('keeps CRLF line endings', () => {
    expect(setFrontMatterField('# X\r\nY\r\n', 'type', 'world')).toBe(
      '---\r\ntype: world\r\n---\r\n# X\r\nY\r\n',
    )
  })

  test('round trips values that need quotes', () => {
    for (const value of ['a: b', '#tag', 'x, y', '', ' lead']) {
      if (value === '') continue
      const text = setFrontMatterField('', 'v', value)
      expect(parseFrontMatter(text).data.v).toBe(value)
    }
    expect(formatValue(['plain', 'with, comma'])).toBe('[plain, "with, comma"]')
  })
})
