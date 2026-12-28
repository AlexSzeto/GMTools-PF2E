import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, render } from '@testing-library/preact'
import { html } from 'htm/preact'
import { clearSummaries, summaryCache } from '../rules/rules-api.mjs'
import { cardImageSrc, filterCards } from './card-api.mjs'
import { StatBlock } from './stat-block.mjs'

beforeEach(() => {
  // Rules links look their entries up; here the library answers with nothing.
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{"summaries":{}}', { status: 200 })),
  )
})

afterEach(() => {
  cleanup()
  clearSummaries()
  vi.unstubAllGlobals()
})

const dagon = {
  name: 'Dagon',
  class: 'Cleric',
  level: 2,
  size: 'med',
  traits: ['dwarf'],
  perception: 8,
  senses: ['darkvision'],
  attributes: { str: 4, dex: 2, con: 1, int: 0, wis: 3, cha: -1 },
  ac: 15,
  saves: { fort: 7, ref: 4, will: 9 },
  hp: 28,
  weaknesses: [{ type: 'cold iron', value: 3 }],
  speeds: { land: 20 },
  strikes: [
    {
      name: 'warhammer',
      range: 'melee',
      actions: '1',
      bonus: 9,
      traits: ['shove'],
      damage: '1d8+4 bludgeoning',
    },
  ],
  spellcasting: [
    {
      name: 'Divine Prepared Spells',
      dc: 17,
      attack: 7,
      ranks: [
        { rank: 1, spells: [{ name: 'heal', id: 'spell/heal', count: 2 }] },
        { rank: 0, spells: [{ name: 'shield' }] },
      ],
    },
  ],
  abilities: [
    {
      name: 'Grim Rebuke',
      actions: 'reaction',
      category: 'defensive',
      body: 'Dagon scowls. The attacker is [frightened 1](rules:condition/frightened?value=1).',
    },
  ],
  body: 'A grim priest. <b>x</b>',
  illustration: 'card-illustrations/dagon.png',
}

describe('stat block', () => {
  test('draws the name, class and level, size and traits as text', () => {
    const view = render(html`<${StatBlock} card=${dagon} />`)
    expect(view.getByText('Dagon')).toBeTruthy()
    expect(view.getByText('Cleric 2')).toBeTruthy()
    const traits = view.container.querySelector('[data-traits]')
    expect(traits.textContent).toBe('Medium, dwarf')
    expect(traits.querySelector('[data-pill]')).toBeNull()
  })

  test('draws the numbers in stat block order', () => {
    const view = render(html`<${StatBlock} card=${dagon} />`)
    const text = (stat) =>
      view.container.querySelector(`[data-stat="${stat}"]`).textContent
    expect(text('Perception')).toMatch(/Perception\s+\+8; darkvision/)
    expect(text('Attributes')).toMatch(/Str\s*\+4, Dex\s*\+2/)
    expect(text('Defenses')).toMatch(/AC\s*15\s*; Fort\s*\+7/)
    expect(text('HP')).toMatch(/HP 28\s*; Weaknesses cold iron 3/)
    expect(text('Speed')).toMatch(/20 feet/)
    expect(view.container.querySelector('[data-strike]').textContent).toMatch(
      /Melee\s*a\s*warhammer \+9 \(shove\), Damage 1d8\+4 bludgeoning/,
    )
    expect(
      view.container
        .querySelector('[data-strike] [data-glyph]')
        .getAttribute('aria-label'),
    ).toBe('One action')
  })

  test('links spells and conditions, and strikes out what the library lacks', async () => {
    summaryCache.value = new Map([
      ['spell/heal', { id: 'spell/heal', kind: 'spell', name: 'Heal' }],
      ['condition/frightened', null],
      ['trait/shove', { id: 'trait/shove', kind: 'trait', name: 'Shove' }],
      ['trait/dwarf', { id: 'trait/dwarf', kind: 'trait', name: 'Dwarf' }],
    ])
    const view = render(html`<${StatBlock} card=${dagon} />`)
    const spells = view.container.querySelector('[data-spellcasting]')
    expect(spells.textContent).toMatch(/DC 17; attack \+7/)
    expect(
      spells.querySelector('[data-rules-link="spell/heal?rank=1"]'),
    ).toBeTruthy()
    expect(spells.textContent).toMatch(/heal \(×2\)/)
    expect(spells.textContent).toMatch(/Cantrips \(1st\)\s*shield/)
    expect(
      view.container.querySelector(
        '[data-missing-rules="condition/frightened"]',
      ),
    ).toBeTruthy()
    expect(
      view.container.querySelector('[data-rules-link="trait/shove"]'),
    ).toBeTruthy()
  })

  test('shows the illustration and the description, never HTML', () => {
    const view = render(html`<${StatBlock} card=${dagon} />`)
    expect(view.container.querySelector('img').getAttribute('src')).toBe(
      '/campaign-card-art/dagon.png',
    )
    expect(view.container.textContent).toContain('A grim priest.')
    expect(view.container.querySelector('b')).toBeNull()
  })

  test('is one font step smaller: 14px name, 12px text and traits', () => {
    const view = render(html`<${StatBlock} card=${dagon} />`)
    const block = view.container.querySelector('[data-stat-block]')
    // Read from goober's sheet: happy-dom does not compute these rules.
    const sheet = [...document.querySelectorAll('style#_goober')]
      .map((style) => style.textContent)
      .join('')
    const scope = [...block.classList].find((c) => sheet.includes(`.${c}{`))
    const rule = (selector) =>
      sheet.split(`.${scope}${selector}{`)[1].split('}')[0]
    expect(rule('')).toContain('font-size:12px')
    expect(rule(' .heading')).toContain('font-size:14px')
    expect(rule(' .traits')).toContain('font-size:12px')
    const texts = [...block.querySelectorAll('.text > [style]')]
    expect(texts.length).toBeGreaterThan(0)
    for (const text of texts) expect(text.style.fontSize).toBe('12px')
  })

  test('trait links are capitalized like the rest of the traits line', () => {
    const view = render(html`<${StatBlock} card=${dagon} />`)
    const block = view.container.querySelector('[data-stat-block]')
    const sheet = [...document.querySelectorAll('style#_goober')]
      .map((style) => style.textContent)
      .join('')
    const scope = [...block.classList].find((c) => sheet.includes(`.${c}{`))
    const rule = (selector) =>
      sheet.split(`.${scope}${selector}{`)[1]?.split('}')[0] ?? ''
    expect(rule(' .traits')).toContain('text-transform:uppercase')
    // A link is a button, which browsers reset to text-transform: none.
    expect(rule(' .traits button')).toContain('text-transform:inherit')
  })
})

describe('card helpers', () => {
  test('illustrations come from card art, the image library or the web', () => {
    expect(cardImageSrc('card-illustrations/a b.png')).toBe(
      '/campaign-card-art/a%20b.png',
    )
    expect(cardImageSrc('portrait-zekie.png')).toBe(
      '/campaign-media/portrait-zekie.png',
    )
    expect(cardImageSrc('https://example.com/a.png')).toBe(
      'https://example.com/a.png',
    )
    expect(cardImageSrc('')).toBeNull()
  })

  test('filters by name, type and traits', () => {
    const cards = [dagon, { name: 'Hound', level: 1, traits: [] }]
    expect(filterCards(cards, 'dwarf cleric').map((c) => c.name)).toEqual([
      'Dagon',
    ])
    expect(filterCards(cards, 'creature 1').map((c) => c.name)).toEqual([
      'Hound',
    ])
    expect(filterCards(cards, '')).toHaveLength(2)
  })
})
