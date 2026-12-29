import { describe, expect, test } from 'vitest'
import {
  NAME_KINDS,
  NameRequestError,
  buildNamePrompt,
  createNameService,
  parseNames,
} from './service.mjs'

const GOOD = JSON.stringify({
  names: [
    {
      name: 'Stonebrow',
      meaning: 'brow of stone',
      description: 'A stern clan.',
    },
    { name: 'Ironvein', meaning: 'iron in the rock', description: 'Miners.' },
  ],
})

function scripted(...answers) {
  const prompts = []
  return {
    prompts,
    generate: async (prompt) => {
      prompts.push(prompt)
      return answers.shift() ?? ''
    },
  }
}

describe('buildNamePrompt', () => {
  test('names the kind, criteria, count and campaign', () => {
    const prompt = buildNamePrompt({
      kind: 'faction',
      prompt: 'stern dwarf mining clan',
      campaign: {
        name: 'Shadow of Ashes',
        description: 'Continuing Adventures in Uruzad Wilds',
      },
      count: 5,
    })
    expect(prompt).toContain('5 different faction, guild or organization names')
    expect(prompt).toContain('"stern dwarf mining clan"')
    expect(prompt).toContain(
      '"Shadow of Ashes" (Continuing Adventures in Uruzad Wilds)',
    )
    expect(prompt).toContain('"meaning"')
  })

  test('asks for 5 names when no count is given', () => {
    expect(buildNamePrompt({ kind: 'place', prompt: 'x' })).toContain(
      'list of 5 different',
    )
  })

  test('leaves the setting out with no campaign name', () => {
    expect(buildNamePrompt({ kind: 'person', prompt: 'x' })).not.toContain(
      'campaign',
    )
  })
})

describe('parseNames', () => {
  test('reads an object with names or a bare array', () => {
    expect(parseNames(GOOD).map((n) => n.name)).toEqual([
      'Stonebrow',
      'Ironvein',
    ])
    expect(parseNames('[{"name":"Iga"}]')).toEqual([
      { name: 'Iga', meaning: '', description: '' },
    ])
  })

  test('ignores think blocks and code fences', () => {
    const text =
      '<think>hmm, names</think>\n```json\n[{"name":"Kerissa","meaning":" sharp "}]\n```'
    expect(parseNames(text)).toEqual([
      { name: 'Kerissa', meaning: 'sharp', description: '' },
    ])
  })

  test('repairs an answer cut off mid-way', () => {
    expect(
      parseNames('[{"name":"Auric"},{"name":"Daramir"},{"name":"Om').map(
        (n) => n.name,
      ),
    ).toEqual(['Auric', 'Daramir'])
    expect(
      parseNames('{"names":[{"name":"Auric"},{"name":"Da').map((n) => n.name),
    ).toEqual(['Auric'])
  })

  test('drops entries without a name and duplicates', () => {
    expect(
      parseNames(
        '[{"name":""},{"meaning":"x"},{"name":"Yi\'tha"},{"name":"yi\'tha"}]',
      ),
    ).toEqual([{ name: "Yi'tha", meaning: '', description: '' }])
  })

  test('returns null for unusable answers', () => {
    expect(parseNames('Here are some names: Bob, Ann')).toBe(null)
    expect(parseNames('{"names":[]}')).toBe(null)
    expect(parseNames('{"other":1}')).toBe(null)
    expect(parseNames('')).toBe(null)
  })
})

describe('name service', () => {
  test('asks the model with the campaign and returns the names', async () => {
    const llm = scripted(GOOD)
    const service = createNameService({
      llm,
      getCampaign: () => ({ name: 'Shadow of Ashes' }),
    })
    const names = await service.generateNames({
      kind: 'faction',
      prompt: 'dwarf clan',
    })
    expect(names).toHaveLength(2)
    expect(llm.prompts[0]).toContain('Shadow of Ashes')
  })

  test('retries an unusable answer, then succeeds', async () => {
    const llm = scripted('nope', 'still nope', GOOD)
    const service = createNameService({ llm })
    expect(
      await service.generateNames({ kind: 'person', prompt: 'x' }),
    ).toHaveLength(2)
    expect(llm.prompts).toHaveLength(3)
  })

  test('gives up after two retries with a 502', async () => {
    const llm = scripted('a', 'b', 'c', GOOD)
    const service = createNameService({ llm })
    const error = await service
      .generateNames({ kind: 'person', prompt: 'x' })
      .catch((e) => e)
    expect(error.status).toBe(502)
    expect(llm.prompts).toHaveLength(3)
  })

  test('trims to the count asked for', async () => {
    const service = createNameService({ llm: scripted(GOOD) })
    expect(
      await service.generateNames({ kind: 'person', prompt: 'x', count: 1 }),
    ).toHaveLength(1)
  })

  test('rejects an unknown kind or an empty prompt', async () => {
    const service = createNameService({ llm: scripted() })
    await expect(
      service.generateNames({ kind: 'dragon', prompt: 'x' }),
    ).rejects.toBeInstanceOf(NameRequestError)
    await expect(
      service.generateNames({ kind: 'person', prompt: '  ' }),
    ).rejects.toThrow('Describe')
    expect(Object.keys(NAME_KINDS)).toEqual([
      'person',
      'place',
      'faction',
      'item',
    ])
    // Tavern names were dropped as too specific.
    await expect(
      service.generateNames({ kind: 'tavern', prompt: 'rowdy dockside inn' }),
    ).rejects.toThrow('Unknown name kind "tavern"')
  })
})
