import { describe, expect, test } from 'vitest'
import {
  appendSnippet,
  insertSnippetBefore,
  moveSnippetToEnd,
  replaceSnippet,
  splitFrontMatter,
  splitSnippets,
  swapSnippets,
  wordCount,
} from './snippets.mjs'

const texts = (doc) => splitSnippets(doc).map((s) => s.text)

describe('splitFrontMatter', () => {
  test('separates front matter from the body', () => {
    const doc = '---\ntype: npc\n---\n# Iga\n'
    expect(splitFrontMatter(doc)).toEqual({
      frontMatter: '---\ntype: npc\n---\n',
      body: '# Iga\n',
      bodyStart: 18,
    })
  })

  test('a document without front matter is all body', () => {
    expect(splitFrontMatter('# Iga')).toEqual({
      frontMatter: '',
      body: '# Iga',
      bodyStart: 0,
    })
  })
})

describe('splitSnippets', () => {
  test('a blank line separates snippets; several blank lines count as one', () => {
    expect(texts('# Title\n\nFirst para\nline two\n\n\n\n- a\n- b\n')).toEqual([
      '# Title',
      'First para\nline two',
      '- a\n- b',
    ])
  })

  test('a code fence with blank lines inside stays one snippet', () => {
    const doc = 'Before\n\n```\nRead aloud:\n\nThe door creaks.\n```\n\nAfter'
    expect(texts(doc)).toEqual([
      'Before',
      '```\nRead aloud:\n\nThe door creaks.\n```',
      'After',
    ])
  })

  test('tilde fences and longer fences close only on a matching fence', () => {
    const doc = '~~~~\na\n\n```\n\nb\n~~~~\n\nc'
    expect(texts(doc)).toEqual(['~~~~\na\n\n```\n\nb\n~~~~', 'c'])
  })

  test('front matter is not a snippet and offsets point into the whole file', () => {
    const doc = '---\ntype: npc\n---\n# Iga\n\nA guard.\n'
    const snippets = splitSnippets(doc)
    expect(snippets.map((s) => s.text)).toEqual(['# Iga', 'A guard.'])
    for (const s of snippets) expect(doc.slice(s.start, s.end)).toBe(s.text)
  })

  test('CRLF line endings are kept out of snippet text', () => {
    expect(texts('# A\r\n\r\nB\r\nC\r\n')).toEqual(['# A', 'B\r\nC'])
  })

  test('an empty or blank document has no snippets', () => {
    expect(splitSnippets('')).toEqual([])
    expect(splitSnippets('\n\n  \n')).toEqual([])
  })
})

describe('replaceSnippet', () => {
  const doc = '---\ntype: npc\n---\n# Iga\n\nA guard.\n\n\n- tall\n- quiet\n'

  test('replacing a snippet with itself leaves the file byte-identical', () => {
    for (const s of splitSnippets(doc)) {
      expect(replaceSnippet(doc, s, s.text)).toBe(doc)
    }
  })

  test('replaces only the edited snippet', () => {
    const [, second] = splitSnippets(doc)
    expect(replaceSnippet(doc, second, 'A loyal guard.\nOf the keep.')).toBe(
      '---\ntype: npc\n---\n# Iga\n\nA loyal guard.\nOf the keep.\n\n\n- tall\n- quiet\n',
    )
  })

  test('trailing whitespace on the new text is dropped', () => {
    const [first] = splitSnippets(doc)
    expect(replaceSnippet(doc, first, '# Iga Stone\n\n')).toBe(
      doc.replace('# Iga', '# Iga Stone'),
    )
  })

  test('an emptied snippet is removed with its blank lines', () => {
    const [, second, third] = splitSnippets(doc)
    expect(replaceSnippet(doc, second, '  ')).toBe(
      '---\ntype: npc\n---\n# Iga\n\n- tall\n- quiet\n',
    )
    expect(replaceSnippet(doc, third, '')).toBe(
      '---\ntype: npc\n---\n# Iga\n\nA guard.\n',
    )
  })

  test('removing the only snippet leaves an empty body', () => {
    const one = '# Only\n'
    expect(replaceSnippet(one, splitSnippets(one)[0], '')).toBe('')
  })
})

describe('wordCount', () => {
  test('skips front matter and bare punctuation', () => {
    expect(
      wordCount('---\ntype: npc\n---\n# Iga\n\nA tall - quiet guard.'),
    ).toBe(5)
    expect(wordCount(null)).toBe(0)
  })
})

describe('appendSnippet', () => {
  test('adds the snippet after one blank line', () => {
    expect(appendSnippet('# Iga\n\nA priest.\n', 'Owes a favor.')).toBe(
      '# Iga\n\nA priest.\n\nOwes a favor.\n',
    )
    expect(appendSnippet('# Iga\n\n\n', 'Owes a favor.\n\n')).toBe(
      '# Iga\n\nOwes a favor.\n',
    )
  })

  test('a blank snippet leaves the document as it was', () => {
    expect(appendSnippet('# Iga\n', '  \n')).toBe('# Iga\n')
  })

  test('an empty document gets just the snippet', () => {
    expect(appendSnippet('', 'First line.')).toBe('First line.\n')
  })
})

describe('insertSnippetBefore', () => {
  test('puts the new snippet above the given one, with a blank line', () => {
    const text = '---\ntype: npc\n---\n# Iga\n\nA dwarf.\n'
    const [, second] = splitSnippets(text)
    expect(insertSnippetBefore(text, second, '![Iga](images/iga.png)')).toBe(
      '---\ntype: npc\n---\n# Iga\n\n![Iga](images/iga.png)\n\nA dwarf.\n',
    )
  })

  test('a blank snippet changes nothing', () => {
    const text = '# Iga\n'
    const [first] = splitSnippets(text)
    expect(insertSnippetBefore(text, first, '  \n')).toBe(text)
  })
})

describe('swapSnippets and moveSnippetToEnd', () => {
  const TEXT = '---\ntype: npc\n---\n# Iga\n\nOne.\n\nTwo\nlines.\n'
  test('swaps two snippets either way round and keeps the rest', () => {
    const [heading, one, two] = splitSnippets(TEXT)
    const swapped = '---\ntype: npc\n---\n# Iga\n\nTwo\nlines.\n\nOne.\n'
    expect(swapSnippets(TEXT, one, two)).toBe(swapped)
    expect(swapSnippets(TEXT, two, one)).toBe(swapped)
    expect(swapSnippets(TEXT, heading, two)).toBe(
      '---\ntype: npc\n---\nTwo\nlines.\n\nOne.\n\n# Iga\n',
    )
    expect(swapSnippets(TEXT, one, one)).toBe(TEXT)
  })

  test('moves a snippet to the end', () => {
    const [, one] = splitSnippets(TEXT)
    expect(moveSnippetToEnd(TEXT, one)).toBe(
      '---\ntype: npc\n---\n# Iga\n\nTwo\nlines.\n\nOne.\n',
    )
  })
})
