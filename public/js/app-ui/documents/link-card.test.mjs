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
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'

const DOC = [
  '# Notes',
  '',
  'The [priest](card:Dagon) waits.',
  '',
  '[Dagon](<card:Dagon>)',
  '',
  '[Fireball](rules:spell/fireball?rank=4)',
  '',
  '[Gone](rules:spell/gone)',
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
  const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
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

  test('a spell shows its type and its description cut to four lines, without its stat lines', async () => {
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
      /\.excerpt\{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;line-clamp:4;overflow:hidden;\}/,
    )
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

  test('a click shows the card in the Card Grid', async () => {
    const { state } = await open()
    fireEvent.click(await card('card:Dagon'))
    fireEvent.click(await card('rules:spell/fireball?rank=4'))
    await waitFor(() =>
      expect(state.gridCards.value.map((c) => c.id)).toEqual([
        'card:Dagon',
        'rules:spell/fireball?rank=4',
      ]),
    )
  })

  test('a right-click lists Edit homebrew, Join encounter and What links here where they apply', async () => {
    await open()
    expect(await menuLabels(await card('card:Dagon'))).toEqual([
      'Edit homebrew',
      'Join encounter',
    ])
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() =>
      expect(within(document.body).queryAllByRole('menuitem')).toHaveLength(0),
    )
    expect(await menuLabels(await card('rules:spell/fireball?rank=4'))).toEqual(
      ['What links here'],
    )
  })
})
