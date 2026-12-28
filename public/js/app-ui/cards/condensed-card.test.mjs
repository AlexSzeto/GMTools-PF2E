import { afterEach, describe, expect, test } from 'vitest'
import { cleanup, render } from '@testing-library/preact'
import { html } from 'htm/preact'
import {
  CondensedCard,
  condensedStats,
  creatureNumbers,
} from './condensed-card.mjs'

afterEach(cleanup)

describe('condensed card', () => {
  test('numbers come from a homebrew or a library creature', () => {
    const card = {
      name: 'Grom',
      hp: 40,
      ac: 18,
      perception: 9,
      saves: { fort: 8, ref: 5, will: 11 },
    }
    expect(creatureNumbers(card)).toEqual({
      maxHp: 40,
      ac: 18,
      perception: 9,
      fort: 8,
      ref: 5,
      will: 11,
    })
    expect(creatureNumbers({ kind: 'creature', hp: 24, saves: {} })).toEqual({
      maxHp: 24,
      ac: null,
      perception: null,
      fort: null,
      ref: null,
      will: null,
    })
  })

  test('the stats line leaves out what is not set and signs modifiers', () => {
    expect(
      condensedStats({
        maxHp: 24,
        ac: 15,
        perception: 7,
        fort: null,
        will: -1,
      }),
    ).toEqual([
      ['HP', '24'],
      ['AC', '15'],
      ['Perception', '+7'],
      ['Will', '-1'],
    ])
    expect(condensedStats({})).toEqual([])
  })

  test('draws the heading and the stats line, then its children', () => {
    const { container } = render(
      html`<${CondensedCard}
        name="Grom"
        type="Cleric 3"
        stats=${[
          ['HP', '40'],
          ['AC', '18'],
        ]}
        data-test-card
        ><p data-extra>Note</p><//
      >`,
    )
    const card = container.querySelector('[data-test-card]')
    expect(card.querySelector('.heading').textContent).toBe('GromCleric 3')
    expect(
      card.querySelector('[data-condensed-stats]').textContent.trim(),
    ).toBe('HP 40; AC 18')
    expect(card.querySelector('[data-extra]').textContent).toBe('Note')
  })

  test('no stats, no stats line', () => {
    const { container } = render(
      html`<${CondensedCard} name="Fireball" type="Spell 3" />`,
    )
    expect(container.querySelector('[data-condensed-stats]')).toBeNull()
  })
})
