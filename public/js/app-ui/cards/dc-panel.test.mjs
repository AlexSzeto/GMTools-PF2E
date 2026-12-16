import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { DC_STORAGE_KEY, DcPanel, readDcChoice } from './dc-panel.mjs'
import { cardsFor } from './index.mjs'

function memoryStorage(initial = {}) {
  const data = { ...initial }
  return {
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = String(value)
    },
    data,
  }
}

/** Opens the dropdown with id `id` and picks `option`. */
function pick(id, option) {
  fireEvent.click(document.getElementById(id))
  const popover = document.querySelector('[data-select-popover]')
  fireEvent.click(within(popover).getByRole('option', { name: option }))
}

const shownDc = () => document.querySelector('[data-dc]').textContent
const currentRow = () =>
  document.querySelector('[data-dc-panel] tr[data-current]').textContent

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('DcPanel', () => {
  test('a level 5 hard uncommon DC is 24, and the table marks level 5', () => {
    const storage = memoryStorage()
    render(html`<${DcPanel} storage=${storage} />`)
    expect(shownDc()).toBe('15')
    pick('dc-value', 'Level 5')
    pick('dc-difficulty', 'Hard (+2)')
    pick('dc-rarity', 'Uncommon (+2)')
    expect(shownDc()).toBe('24')
    expect(currentRow()).toBe('Level 524')
    expect(JSON.parse(storage.data[DC_STORAGE_KEY])).toEqual({
      basis: 'level',
      value: '5',
      difficulty: '4',
      rarity: '1',
    })
  })

  test('switching basis shows that table', () => {
    render(html`<${DcPanel} storage=${memoryStorage()} />`)
    pick('dc-basis', 'Proficiency')
    expect(shownDc()).toBe('10')
    pick('dc-value', 'Expert')
    expect(shownDc()).toBe('20')
    pick('dc-basis', 'Spell rank')
    expect(currentRow()).toBe('1st rank15')
  })

  test('keeps the last choices and ignores bad ones', () => {
    const storage = memoryStorage({
      [DC_STORAGE_KEY]: JSON.stringify({
        basis: 'rank',
        value: '3',
        difficulty: '5',
        rarity: '0',
      }),
    })
    render(html`<${DcPanel} storage=${storage} />`)
    expect(shownDc()).toBe('25')
    expect(
      readDcChoice(memoryStorage({ [DC_STORAGE_KEY]: '{"basis":"nope"}' })),
    ).toMatchObject({ basis: 'level', value: '1' })
  })
})

describe('DCs menu entry', () => {
  test('floats the DCs panel', async () => {
    const app = createWorkspace({ extensions: [cardsFor] })
    render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    const entry = app.state.menuEntries.value.find((e) => e.id === 'dcs')
    entry.onClick()
    await waitFor(() =>
      expect(app.state.floating.value.map((p) => p.id)).toContain('dcs:dcs'),
    )
    await waitFor(() =>
      expect(document.querySelector('[data-dc-panel]')).toBeTruthy(),
    )
  })
})
