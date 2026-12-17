import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { clearSummaries } from '../rules/rules-api.mjs'
import { EditableCard, cardMenuItems } from './editable-card.mjs'

const DAGON = {
  name: 'Dagon',
  class: 'Cleric',
  level: 2,
  size: 'med',
  traits: ['dwarf'],
  hp: 28,
  body: 'Keeps the shrine.',
}

const PATHBUILDER = {
  success: true,
  build: {
    name: 'Valeros',
    class: 'Fighter',
    level: 1,
    ancestry: 'Human',
    sizeName: 'Medium',
    attributes: { ancestryhp: 8, classhp: 10, speed: 25 },
    abilities: { str: 18, dex: 14, con: 14, int: 10, wis: 12, cha: 10 },
    proficiencies: { perception: 4, fortitude: 4, reflex: 4, will: 2 },
    acTotal: { acTotal: 18 },
  },
}

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      const u = new URL(url, 'http://localhost')
      if (u.pathname === '/api/campaign/cards/one') return Response.json(DAGON)
      if (u.pathname === '/api/campaign/cards') return Response.json([DAGON])
      if (u.pathname === '/api/rules/summaries')
        return Response.json({ summaries: {} })
      return new Response('{}', { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  clearSummaries()
  vi.unstubAllGlobals()
})

let lastMenu = []

/** Dagon as an editable card, saving to a stand-in. */
function showDagon() {
  const save = vi.fn(async (card) => card)
  const view = render(
    html`<div
      onContextMenu=${(event) => {
        lastMenu = cardMenuItems(event)
      }}
    >
      <${EditableCard}
        card=${DAGON}
        find=${async () => null}
        save=${save}
        delay=${10}
      />
    </div>`,
  )
  const card = view.container.querySelector('[data-editable-card]')
  return { view, save, card }
}

/** Runs the card's right-click menu item `id`. */
function runMenu(card, id) {
  fireEvent.contextMenu(card.querySelector('[data-stat-block]'))
  act(() => {
    lastMenu.find((item) => item.id === id).run()
  })
}

const field = (card, id) =>
  card.querySelector(`[data-section-editor] [id$="-${id}"]`)

/** Opens the dropdown with id `id` and picks `option`. */
function pick(id, option) {
  fireEvent.click(document.getElementById(id))
  const popover = document.querySelector('[data-select-popover]')
  fireEvent.click(within(popover).getByRole('option', { name: option }))
}

describe('creature builder', () => {
  test('builds numbers from the tables and saves them on the card', async () => {
    const { card, save } = showDagon()
    runMenu(card, 'build')
    const builder = await waitFor(() => {
      const el = document.querySelector('[data-creature-builder]')
      expect(el).toBeTruthy()
      return el
    })
    pick('builder-level', '3')
    pick('builder-road-map', 'Brute')
    const preview = builder.querySelector('[data-stat-block]')
    expect(preview.querySelector('[data-strike]').textContent).toContain(
      'club +14, Damage 1d10+6 bludgeoning',
    )
    expect(preview.querySelector('[data-stat="HP"]').textContent).toContain(
      '59',
    )

    fireEvent.click(document.querySelector('[data-use-numbers]'))
    await waitFor(() =>
      expect(document.querySelector('[data-creature-builder]')).toBeNull(),
    )
    await waitFor(() => expect(save).toHaveBeenCalled())
    const [saved, from] = save.mock.calls.at(-1)
    expect(from).toBe('Dagon')
    expect(saved).toMatchObject({ name: 'Dagon', level: 3, hp: 59 })
    expect(saved.body).toBe('Keeps the shrine.')
    expect(saved.strikes.length).toBeGreaterThan(0)
    // The card shows the new numbers, open at its name.
    expect(field(card, 'name').value).toBe('Dagon')
    expect(field(card, 'level').value).toBe('3')
    expect(card.querySelector('[data-stat="HP"]').textContent).toContain('59')
  })
})

describe('Pathbuilder import', () => {
  test('shows a plain error for text that is not an export', async () => {
    const { card } = showDagon()
    runMenu(card, 'import')
    const modal = await waitFor(() => {
      const el = document.querySelector('[data-pathbuilder-import]')
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.input(modal.querySelector('#pathbuilder-json'), {
      target: { value: 'hello' },
    })
    fireEvent.click(document.querySelector('[data-import]'))
    await within(modal).findByText(/That is not JSON/)
  })

  test('replaces the card with the character, under its name', async () => {
    const { card, save } = showDagon()
    runMenu(card, 'import')
    const modal = await waitFor(() => {
      const el = document.querySelector('[data-pathbuilder-import]')
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.input(modal.querySelector('#pathbuilder-json'), {
      target: { value: JSON.stringify(PATHBUILDER) },
    })
    fireEvent.click(document.querySelector('[data-import]'))
    await waitFor(() => expect(field(card, 'name').value).toBe('Valeros'))
    expect(field(card, 'class').value).toBe('Fighter')
    expect(field(card, 'level').value).toBe('1')
    expect(field(card, 'traits').value).toBe('human')
    await waitFor(() => expect(save).toHaveBeenCalled())
    const [saved, from] = save.mock.calls.at(-1)
    expect(from).toBe('Dagon')
    expect(saved).toMatchObject({ name: 'Valeros', class: 'Fighter', ac: 18 })
  })
})
