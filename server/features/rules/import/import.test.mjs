import path from 'path'
import { fileURLToPath } from 'url'
import { describe, expect, it } from 'vitest'
import { runImport } from './import.mjs'
import { htmlToMarkdown } from './html-to-markdown.mjs'
import { convertFormula, enrich } from './enrichers.mjs'
import { splitSpellName } from './mappers/creature.mjs'

const FIXTURE = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'fixtures',
  'foundry',
)

// Real Foundry pf2e files (commit 312d70f), trimmed to a few documents.
const { entries, report } = runImport({ root: FIXTURE, ref: 'test' })
const byId = new Map(entries.map((entry) => [entry.id, entry]))

describe('runImport on real Foundry files', () => {
  it('maps every document with nothing blocking the write', () => {
    expect(report.errors).toEqual([])
    expect(report.blocked).toEqual([])
    expect(report.byKind).toMatchObject({
      condition: 13,
      spell: 4,
      action: 1,
      effect: 1,
      creature: 2,
      rule: 1,
    })
  })

  it('binds a spell’s damage prose to its roll and heightens by interval', () => {
    const fireball = byId.get('spell/fireball')
    expect(fireball).toMatchObject({
      rank: 3,
      actions: '2',
      traditions: ['arcane', 'primal'],
      stats: {
        range: '500 feet',
        area: '20-foot burst',
        defense: 'basic Reflex',
      },
      scaling: { by: 'rank', base: 3, interval: 1, add: { d0: '2d6' } },
      rolls: {
        d0: { type: 'damage', parts: [{ formula: '6d6', types: ['fire'] }] },
      },
      source: {
        book: 'Pathfinder Player Core',
        license: 'ORC',
        remaster: true,
      },
    })
    expect(fireball.body).toContain('dealing [6d6 fire](roll:d0) damage')
    expect(fireball.body).toContain(
      '**Heightened (+1)** The damage increases by 2d6.',
    )
  })

  it('keeps a cantrip apart and marks healing rolls', () => {
    expect(byId.get('spell/electric-arc')).toMatchObject({
      subkind: 'cantrip',
      rank: 1,
    })
    expect(byId.get('spell/heal').rolls.d0).toMatchObject({ healing: true })
  })

  it('maps valued conditions with their modifiers and links between them', () => {
    expect(byId.get('condition/frightened')).toMatchObject({
      valued: true,
      modifiers: [{ type: 'status', selector: 'all', value: '-value' }],
    })
    expect(byId.get('condition/blinded').body).toContain(
      '[Dazzled](rules:condition/dazzled)',
    )
  })

  it('maps a creature’s stat block, strikes, abilities and spells', () => {
    const goblin = byId.get('creature/goblin-warrior')
    expect(goblin).toMatchObject({
      level: -1,
      size: 'sm',
      ac: 16,
      hp: 6,
      saves: { fort: 5, ref: 7, will: 3 },
      speeds: { land: 25 },
    })
    const bow = goblin.strikes.find((strike) => strike.name === 'Shortbow')
    expect(bow).toMatchObject({ range: 'ranged', bonus: 7 })
    expect(bow.traits).toContain('range-increment-60')
    const scamp = byId.get('creature/air-scamp')
    expect(scamp.spellcasting[0]).toMatchObject({
      type: 'innate',
      dc: 17,
      attack: 9,
    })
    const breath = scamp.abilities.find(
      (ability) => ability.name === 'Sirocco Breath',
    )
    expect(breath.body).toContain('[DC 17 basic Reflex](roll:c0) save')
  })

  it('imports the GM Screen pages with a header row on their tables', () => {
    const page = byId.get('rule/gm-screen/conditions')
    expect(page.group).toBe('GM Screen')
    expect(
      page.body.startsWith(
        '| | |\n| --- | --- |\n| [Blinded](rules:condition/blinded) |',
      ),
    ).toBe(true)
  })

  it('turns trait descriptions into entries', () => {
    expect(byId.get('trait/fire').body).toMatch(/^Effects with the fire trait/)
  })

  it('leaves no Foundry codes behind', () => {
    const text = JSON.stringify(entries)
    expect(text).not.toMatch(/@(UUID|Check|Damage|Template|Localize|Embed)\[/)
    expect(text).not.toContain('[[/')
  })
})

describe('htmlToMarkdown', () => {
  it('converts paragraphs, emphasis, lists and action glyphs', () => {
    expect(
      htmlToMarkdown(
        '<p><strong>Trigger</strong> You <em>fall</em>.</p><ul><li>one</li><li>two</li></ul><p><span class="action-glyph">2</span> Go</p>',
      ),
    ).toBe('**Trigger** You _fall_.\n\n- one\n- two\n\n◆◆ Go')
  })

  it('counts tags it does not know', () => {
    const unknownTags = new Map()
    htmlToMarkdown('<marquee>hi</marquee>', { unknownTags })
    expect(unknownTags.get('marquee')).toBe(1)
  })
})

describe('enrichers', () => {
  const ctx = (extra = {}) => ({
    kind: 'spell',
    vars: { rank: 3 },
    rolls: {},
    index: { resolveUuid: () => null, localize: () => null },
    idFor: () => null,
    count: () => {},
    ...extra,
  })

  it('converts Foundry formula variables', () => {
    expect(convertFormula('(floor(@item.rank/2))d8', ctx())).toBe(
      '(floor(rank/2))d8',
    )
    expect(convertFormula('@item.level', ctx({ kind: 'action' }))).toBe('level')
  })

  it('turns @Damage and @Check into roll links', () => {
    const c = ctx()
    const text = enrich(
      'takes @Damage[2d6[fire]] damage (@Check[reflex|dc:20|basic] save)',
      c,
    )
    expect(text).toBe(
      'takes [2d6 fire](roll:d0) damage ([DC 20 basic Reflex](roll:c0) save)',
    )
    expect(c.rolls.c0).toMatchObject({
      type: 'check',
      stat: 'reflex',
      dc: 20,
      basic: true,
    })
  })

  it('keeps a link label as text when the target is outside the library', () => {
    expect(
      enrich(
        'a @UUID[Compendium.pf2e.equipment-srd.Item.abc]{Longsword}',
        ctx(),
      ),
    ).toBe('a Longsword')
  })
})

describe('splitSpellName', () => {
  it('splits every parenthesis off a creature’s spell name', () => {
    expect(splitSpellName('Invisibility (At Will) (Self Only)')).toEqual({
      name: 'Invisibility',
      frequency: 'at will',
      note: 'Self Only',
    })
    expect(splitSpellName('Truespeech (Constant)')).toEqual({
      name: 'Truespeech',
      frequency: 'constant',
    })
  })
})
