import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { documentsFor } from './index.mjs'
import { cardsFor } from '../cards/index.mjs'
import { rulesFor } from '../rules/index.mjs'
import { combatFor } from '../combat/index.mjs'
import { clearLinkCardEntries } from './link-card.mjs'
import { cardLinks } from './document-renderers.mjs'
import { TooltipProvider } from '../../custom-ui/overlays/tooltip.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'

const DOC = [
  '# Notes',
  '',
  'The [priest](card:Dagon) waits.',
  '',
  'Cast [fireball](rules:spell/fireball?rank=4) at them.',
  '',
  '[Dagon](<card:Dagon>)',
  '',
  '[Fireball](rules:spell/fireball?rank=4)',
  '',
  '[Gone](rules:spell/gone)',
  '',
  '[Hide Armor](rules:item/hide-armor)',
  '',
  '[Hide Armor](rules:item/hide-armor), [Gone](rules:spell/gone) [Dagon](<card:Dagon>)',
  '',
].join('\n')

const DAGON = {
  name: 'Dagon',
  class: 'Cleric',
  level: 2,
  hp: 28,
  ac: 17,
  perception: 8,
  saves: { fort: 9, ref: 5, will: 10 },
  body: 'A drowned priest who still preaches to the tide.',
}

const HIDE_ARMOR = {
  id: 'item/hide-armor',
  kind: 'item',
  name: 'Hide Armor',
  level: 0,
  category: 'Armor',
  stats: {
    Price: '2 gp',
    Bulk: '2',
    Category: 'medium',
    Group: 'leather',
    'AC Bonus': '+3',
  },
  body: 'A mix of furs and sturdy hide.',
}

const FIREBALL = {
  id: 'spell/fireball',
  kind: 'spell',
  name: 'Fireball',
  rank: 3,
  traits: ['fire'],
  stats: { range: '500 feet', area: '20-foot burst' },
  body: 'A roaring blast of fire appears at a spot you designate.\n\nIt deals fire damage.',
}

beforeEach(() => {
  clearLinkCardEntries()
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  // No live streams in a test.
  vi.stubGlobal(
    'EventSource',
    class {
      close() {}
      addEventListener() {}
    },
  )
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      const u = new URL(url, 'http://localhost')
      if (u.pathname === '/api/campaign/documents/content')
        return new Response(DOC, { status: 200 })
      if (u.pathname === '/api/campaign/cards/one')
        return u.searchParams.get('name') === 'Dagon'
          ? Response.json(DAGON)
          : Response.json({ error: 'No homebrew' }, { status: 404 })
      if (u.pathname === '/api/rules/entries/spell/fireball')
        return Response.json({ entry: FIREBALL })
      if (u.pathname === '/api/rules/entries/item/hide-armor')
        return Response.json({ entry: HIDE_ARMOR })
      if (u.pathname === '/api/rules/summaries') {
        const summaries = {}
        for (const id of u.searchParams.get('ids').split(','))
          summaries[id] =
            id === FIREBALL.id
              ? { id, kind: 'spell', name: 'Fireball', rank: 3 }
              : null
        return Response.json({ summaries })
      }
      return Response.json({ error: 'Not here' }, { status: 404 })
    }),
  )
})

afterEach(async () => {
  cleanup()
  // Rules links batch their summary loads on a timer: let it run against the
  // stubbed fetch, not a real one.
  await new Promise((resolve) => setTimeout(resolve, 100))
  vi.unstubAllGlobals()
})

async function open() {
  const app = createWorkspace({
    extensions: [documentsFor, cardsFor, rulesFor, combatFor],
  })
  // Tooltips (and link previews) show inside a provider, as on the page.
  const view = render(
    html`<${TooltipProvider}><${WorkspaceShell} ...${app} load=${false} /><//>`,
  )
  app.state.openColumn(
    { kind: 'document', path: 'notes.md' },
    { title: 'Notes' },
  )
  await view.findByText('Notes')
  return { ...app, view }
}

const card = (target) =>
  waitFor(() => {
    const el = document.querySelector(`[data-link-card="${target}"]`)
    expect(el?.querySelector('.loading')).toBeFalsy()
    expect(el).toBeTruthy()
    return el
  })

async function menuLabels(el) {
  fireEvent.contextMenu(el)
  const items = await within(document.body).findAllByRole('menuitem')
  return items.map((item) =>
    item.textContent.trim().replace(/^(edit_square|flag|link)/, ''),
  )
}

describe('link cards in documents', () => {
  test('a homebrew link alone in its paragraph is the condensed stat block', async () => {
    await open()
    const dagon = await card('card:Dagon')
    expect(dagon.querySelector('.heading').textContent).toBe('DagonCleric 2')
    expect(
      dagon.querySelector('[data-condensed-stats]').textContent.trim(),
    ).toBe('HP 28; AC 17; Perception +8; Fort +9; Ref +5; Will +10')
    // One format: the description follows the numbers, on a 200px card.
    expect(
      dagon.querySelector('[data-condensed-excerpt]').textContent.trim(),
    ).toBe('A drowned priest who still preaches to the tide.')
    expect(getComputedStyle(dagon).width).toBe('200px')
  })

  test('a link inside a sentence stays a link', async () => {
    await open()
    await card('card:Dagon')
    const sentence = [...document.querySelectorAll('[data-snippet]')].find(
      (el) => el.textContent.includes('waits'),
    )
    expect(sentence.querySelector('[data-link-card]')).toBeNull()
    expect(
      sentence.querySelector('[data-scheme-link="card:Dagon"]'),
    ).toBeTruthy()
  })

  test('a spell shows its type and its description cut to eight lines, without its stat lines', async () => {
    await open()
    const fireball = await card('rules:spell/fireball?rank=4')
    expect(fireball.querySelector('.heading').textContent).toBe(
      'FireballSpell 4',
    )
    const excerpt = fireball.querySelector('[data-condensed-excerpt]')
    expect(excerpt.textContent).toContain('A roaring blast of fire')
    expect(fireball.textContent).not.toContain('500 feet')
    expect(fireball.querySelector('[data-condensed-stats]')).toBeNull()
    // happy-dom computes no line clamp: the rule is checked in the styles.
    const styles = [...document.querySelectorAll('style')]
      .map((el) => el.textContent)
      .join('')
    expect(styles).toMatch(
      /\.excerpt\{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:8;line-clamp:8;overflow:hidden;\}/,
    )
  })

  test('an item shows its price, category and AC bonus above its description', async () => {
    await open()
    const armor = await card('rules:item/hide-armor')
    expect(armor.querySelector('.heading').textContent).toBe('Hide ArmorItem 0')
    const stats = armor.querySelector('[data-condensed-stats]')
    expect(stats.textContent.replace(/\s+/g, ' ').trim()).toBe(
      'Price 2 gp; Category medium; AC Bonus +3',
    )
    expect(
      armor.querySelector('[data-condensed-excerpt]').textContent.trim(),
    ).toBe('A mix of furs and sturdy hide.')
  })

  test('several link cards on one line sit side by side', async () => {
    await open()
    const row = await waitFor(() => {
      const el = document.querySelector('[data-link-card-row]')
      expect(el?.querySelectorAll('[data-link-card]')).toHaveLength(2)
      expect(el.querySelector('.loading')).toBeNull()
      return el
    })
    expect(
      [...row.querySelectorAll('[data-link-card]')].map(
        (el) => el.dataset.linkCard,
      ),
    ).toEqual(['rules:item/hide-armor', 'card:Dagon'])
    expect(getComputedStyle(row).display).toBe('flex')
    expect(getComputedStyle(row).flexWrap).toBe('wrap')
    // The one that cannot be loaded shows as its link, in its place.
    expect(row.children[1].querySelector('[data-link-card]')).toBeNull()
    expect(row.children[1].textContent).toContain('Gone')
    // A sentence with links in it stays a paragraph of links.
    const sentence = [...document.querySelectorAll('[data-snippet]')].find(
      (el) => el.textContent.includes('at them'),
    )
    expect(sentence.querySelector('[data-link-card]')).toBeNull()
  })

  test('cardLinks takes links with spaces, commas or semicolons between', async () => {
    // Opening the workspace registers the card: and rules: schemes.
    await open()
    const link = (href) => ({ type: 'link', href, text: 'x' })
    const text = (t) => ({ type: 'text', text: t })
    expect(
      cardLinks([
        link('card:Dagon'),
        text(', '),
        link('rules:spell/fireball'),
      ])?.map((f) => f.index),
    ).toEqual([0, 2])
    expect(
      cardLinks([link('card:Dagon'), text(' and '), link('card:Grom')]),
    ).toBe(null)
    expect(cardLinks([link('card:Dagon'), link('ambush.md')])).toBe(null)
    expect(cardLinks([text(' ')])).toBe(null)
  })

  test('a link that cannot be loaded stays a link', async () => {
    await open()
    await card('rules:spell/fireball?rank=4')
    await waitFor(() => {
      const gone = [...document.querySelectorAll('[data-snippet]')].find((el) =>
        el.textContent.includes('Gone'),
      )
      expect(gone.querySelector('[data-link-card]')).toBeNull()
    })
  })

  test('a click floats the card', async () => {
    const { state } = await open()
    fireEvent.click(await card('card:Dagon'))
    fireEvent.click(await card('rules:spell/fireball?rank=4'))
    await waitFor(() =>
      expect(state.floating.value.map((c) => c.id)).toEqual([
        'card:Dagon',
        'rules:spell/fireball?rank=4',
      ]),
    )
  })

  test('a right-click lists Edit homebrew, Join encounter and What links here where they apply', async () => {
    await open()
    expect(await menuLabels(await card('card:Dagon'))).toEqual([
      'Edit Homebrew',
      'Join Encounter',
    ])
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() =>
      expect(within(document.body).queryAllByRole('menuitem')).toHaveLength(0),
    )
    expect(await menuLabels(await card('rules:spell/fireball?rank=4'))).toEqual(
      ['What Links Here'],
    )
  })
})

describe('link previews', () => {
  const sentence = (words) =>
    [...document.querySelectorAll('[data-snippet]')].find((el) =>
      el.textContent.includes(words),
    )
  const preview = () =>
    document.querySelector('#custom-ui-tooltip-box [data-link-preview]')

  test('hovering a rules link in a sentence shows its condensed card, 200px wide', async () => {
    await open()
    const link = await waitFor(() => {
      const el = sentence('at them')?.querySelector(
        '[data-rules-link="spell/fireball?rank=4"]',
      )
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.mouseEnter(link, { clientX: 40, clientY: 40 })
    const card = await waitFor(
      () => {
        expect(preview()).toBeTruthy()
        return preview()
      },
      { timeout: 2000 },
    )
    expect(card.querySelector('.heading').textContent).toBe('FireballSpell 4')
    expect(
      card.querySelector('[data-condensed-excerpt]').textContent,
    ).toContain('A roaring blast of fire')
    expect(getComputedStyle(card).width).toBe('200px')
    expect(
      getComputedStyle(document.getElementById('custom-ui-tooltip-box')).width,
    ).toBe('200px')
    fireEvent.mouseLeave(link)
    await waitFor(() => expect(preview()).toBeNull())
  })

  test('hovering a homebrew link in a sentence shows its condensed stat block', async () => {
    await open()
    const link = await waitFor(() => {
      const el = sentence('waits')?.querySelector(
        '[data-scheme-link="card:Dagon"]',
      )
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.mouseEnter(link, { clientX: 40, clientY: 40 })
    const card = await waitFor(
      () => {
        expect(preview()).toBeTruthy()
        return preview()
      },
      { timeout: 2000 },
    )
    expect(
      card.querySelector('[data-condensed-stats]').textContent.trim(),
    ).toBe('HP 28; AC 17; Perception +8; Fort +9; Ref +5; Will +10')
  })

  test('a missing entry keeps its text tooltip, and a link card has no preview', async () => {
    await open()
    const gone = await waitFor(() => {
      const el = document.querySelector('[data-missing-rules="spell/gone"]')
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.mouseEnter(gone, { clientX: 40, clientY: 40 })
    await waitFor(
      () =>
        expect(
          document.getElementById('custom-ui-tooltip-box')?.textContent,
        ).toContain('no spell/gone'),
      { timeout: 2000 },
    )
    expect(preview()).toBeNull()
    fireEvent.mouseLeave(gone)
    const dagon = await card('card:Dagon')
    fireEvent.mouseEnter(dagon, { clientX: 40, clientY: 40 })
    await waitFor(
      () =>
        expect(
          document.getElementById('custom-ui-tooltip-box')?.textContent,
        ).toContain('Show Dagon'),
      { timeout: 2000 },
    )
    expect(preview()).toBeNull()
  })
})
