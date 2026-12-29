import { describe, expect, test } from 'vitest'
import {
  blockDropMarkdown,
  blockHeading,
  blockHeadingSlug,
} from './block-drag.mjs'
import { splitSnippets } from './snippets.mjs'

describe('blockHeading', () => {
  test('is the plain text of a block that is only a heading', () => {
    expect(blockHeading('## The Gaping Maw')).toBe('The Gaping Maw')
    expect(blockHeading('### The *Gaping* [Maw](maw.md)\n')).toBe(
      'The Gaping Maw',
    )
  })

  test('is null for anything else', () => {
    expect(blockHeading('A sea cave.')).toBe(null)
    expect(blockHeading('## The Gaping Maw\nA sea cave.')).toBe(null)
    expect(blockHeading('- ## not a block heading')).toBe(null)
  })
})

describe('blockHeadingSlug', () => {
  const DOC = [
    '# Stormhaven',
    '',
    '## Rooms',
    '',
    'Text.',
    '',
    '## Rooms',
    '',
    '## Rooms',
    '',
  ].join('\n')
  const blocks = splitSnippets(DOC)

  test('numbers a repeated heading as the formatted view does', () => {
    expect(blockHeadingSlug(DOC, blocks[0])).toBe('stormhaven')
    expect(blockHeadingSlug(DOC, blocks[1])).toBe('rooms')
    expect(blockHeadingSlug(DOC, blocks[3])).toBe('rooms-1')
    expect(blockHeadingSlug(DOC, blocks[4])).toBe('rooms-2')
  })

  test('is null for a block that is not a heading', () => {
    expect(blockHeadingSlug(DOC, blocks[2])).toBe(null)
  })
})

describe('blockDropMarkdown', () => {
  const block = (text, extra = {}) => ({
    path: 'places/stormhaven.md',
    title: 'Stormhaven',
    text,
    ...extra,
  })

  test('a paragraph goes in as it is', () => {
    expect(blockDropMarkdown(block('A *sea* cave.'), 'iga.md')).toBe(
      'A *sea* cave.',
    )
  })

  test('a heading becomes "Heading (Title)", linked relative to the target', () => {
    expect(blockDropMarkdown(block('## The Gaping Maw'), 'iga.md')).toBe(
      '[The Gaping Maw (Stormhaven)](places/stormhaven.md#the-gaping-maw)',
    )
    expect(
      blockDropMarkdown(block('## The Gaping Maw'), 'places/ports/docks.md'),
    ).toBe('[The Gaping Maw (Stormhaven)](../stormhaven.md#the-gaping-maw)')
  })

  test('uses the numbered slug, and escapes square brackets', () => {
    expect(
      blockDropMarkdown(
        block('## Rooms [old]', { slug: 'rooms-old-1', title: 'Keep [B]' }),
        'iga.md',
      ),
    ).toBe('[Rooms \\[old\\] (Keep \\[B\\])](places/stormhaven.md#rooms-old-1)')
  })
})
