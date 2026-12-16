import { afterEach, describe, expect, test } from 'vitest'
import { cleanup, render } from '@testing-library/preact'
import { html } from 'htm/preact'
import { cardImageSrc, filterCards } from './card-api.mjs'
import { StatBlock } from './stat-block.mjs'

afterEach(cleanup)

const dagon = {
  name: 'Dagon',
  type: 'Cleric 2',
  traits: ['Medium', 'Dwarf'],
  stats: [
    { name: 'Perception', text: '+8; darkvision' },
    { name: 'Str', newline: true, text: '+4' },
    { name: 'Dex', text: '+2' },
    { name: 'AC', hr: true, text: '15' },
    { name: 'Melee', action: 'single', newline: true, text: 'Warhammer +9' },
    {
      name: 'Spells',
      text: 'DC 17; **Cleric Font** Harm (x4) *1st* Bless [reaction] <b>x</b>',
    },
  ],
  description: 'A grim priest.',
  illustration: 'card-illustrations/dagon.png',
}

describe('stat block', () => {
  test('draws the name, type and traits as plain text', () => {
    const view = render(html`<${StatBlock} card=${dagon} />`)
    expect(view.getByText('Dagon')).toBeTruthy()
    expect(view.getByText('Cleric 2')).toBeTruthy()
    const traits = view.container.querySelector('[data-traits]')
    expect(traits.textContent).toBe('Medium · Dwarf')
    expect(traits.querySelector('button, [data-pill]')).toBeNull()
  })

  test('groups lines into paragraphs with rules', () => {
    const view = render(html`<${StatBlock} card=${dagon} />`)
    const paragraphs = view.container.querySelectorAll('.stats p')
    expect(paragraphs).toHaveLength(4)
    expect(paragraphs[1].textContent).toContain('Str +4; Dex +2')
    expect(view.container.querySelectorAll('.stats hr')).toHaveLength(1)
  })

  test('draws action glyphs, bold and italic, and never HTML', () => {
    const view = render(html`<${StatBlock} card=${dagon} />`)
    const melee = view.container.querySelector('[data-stat="Melee"]')
    expect(melee.querySelector('[data-action="single"]').title).toBe(
      'One action',
    )
    const spells = view.container.querySelector('[data-stat="Spells"]')
    expect(spells.querySelector('strong').textContent).toBe('Cleric Font')
    expect(spells.querySelector('em').textContent).toBe('1st')
    expect(spells.querySelector('[data-action="reaction"]')).toBeTruthy()
    expect(spells.querySelector('b')).toBeNull()
    expect(spells.textContent).toContain('<b>x</b>')
  })

  test('shows the illustration and description', () => {
    const view = render(html`<${StatBlock} card=${dagon} />`)
    expect(view.container.querySelector('img').getAttribute('src')).toBe(
      '/campaign-card-art/dagon.png',
    )
    expect(view.getByText('A grim priest.')).toBeTruthy()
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
    const cards = [dagon, { name: 'Hound', type: 'Creature 1', traits: [] }]
    expect(filterCards(cards, 'dwarf cleric').map((c) => c.name)).toEqual([
      'Dagon',
    ])
    expect(filterCards(cards, '')).toHaveLength(2)
  })
})
