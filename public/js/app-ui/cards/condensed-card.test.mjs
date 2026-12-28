import { afterEach, describe, expect, test } from 'vitest'
import { cleanup, render } from '@testing-library/preact'
import { html } from 'htm/preact'
import {
  CondensedCard,
  condensedStats,
  creatureNumbers,
  itemStats,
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

  test('every card is 200px wide and shows its description under the stats line, cut to eight lines', () => {
    const { container } = render(
      html`<${CondensedCard}
        name="Grom"
        type="Cleric 3"
        stats=${[['HP', '40']]}
        excerpt=${'A cleric of **Gorum**.'}
      />`,
    )
    const card = container.querySelector('[data-condensed-card]')
    expect(getComputedStyle(card).width).toBe('200px')
    const excerpt = card.querySelector('[data-condensed-excerpt]')
    expect(excerpt.textContent.trim()).toBe('A cleric of Gorum.')
    expect(excerpt.querySelector('strong').textContent).toBe('Gorum')
    // The stats line comes first.
    expect(
      card
        .querySelector('[data-condensed-stats]')
        .compareDocumentPosition(excerpt) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    // happy-dom computes no line clamp: the rule is checked in the styles.
    const styles = [...document.querySelectorAll('style')]
      .map((el) => el.textContent)
      .join('')
    expect(styles).toMatch(/-webkit-line-clamp:8;line-clamp:8;/)
  })

  test('a long name wraps with the type and level on its first line', () => {
    const { container } = render(
      html`<${CondensedCard}
        name="Ancient Sovereign of the Drowned Choir"
        type="Creature 3"
      />`,
    )
    const heading = container.querySelector('[data-condensed-card] .heading')
    expect(getComputedStyle(heading).alignItems).toBe('flex-start')
  })

  test('no description, no excerpt block', () => {
    const { container } = render(
      html`<${CondensedCard} name="Rex" type="Creature 1" excerpt="  " />`,
    )
    expect(container.querySelector('[data-condensed-excerpt]')).toBeNull()
  })

  test("an item's stats line: price, category, damage and AC bonus, as it has them", () => {
    expect(
      itemStats({
        stats: {
          Price: '1 gp',
          Bulk: '1',
          Hands: '1',
          Damage: '1d8 slashing',
          Category: 'martial',
          Group: 'sword',
        },
      }),
    ).toEqual([
      ['Price', '1 gp'],
      ['Category', 'martial'],
      ['Damage', '1d8 slashing'],
    ])
    expect(
      itemStats({
        stats: {
          Price: '2 gp',
          Category: 'medium',
          'AC Bonus': '+3',
          'Dex Cap': '+2',
        },
      }),
    ).toEqual([
      ['Price', '2 gp'],
      ['Category', 'medium'],
      ['AC Bonus', '+3'],
    ])
    expect(
      itemStats({
        stats: { Price: '100 gp', 'AC Bonus': '+2', Hardness: '8' },
      }),
    ).toEqual([
      ['Price', '100 gp'],
      ['AC Bonus', '+2'],
    ])
    expect(
      itemStats({ stats: { Price: '5 sp', Bulk: '—', Category: 'gem' } }),
    ).toEqual([
      ['Price', '5 sp'],
      ['Category', 'gem'],
    ])
    expect(itemStats({ stats: { Price: '—', Bulk: 'L' } })).toEqual([])
    expect(itemStats({})).toEqual([])
  })
})
