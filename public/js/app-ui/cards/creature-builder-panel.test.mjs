import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { contextMenu } from '../workspace/context-menu.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { clearSummaries } from '../rules/rules-api.mjs'
import { cardsFor } from './index.mjs'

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
  contextMenu.value = null
  vi.unstubAllGlobals()
})

async function editDagon() {
  const app = createWorkspace({ extensions: [cardsFor] })
  const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
  app.state.openColumn(
    { kind: 'card-editor', path: 'Dagon' },
    { title: 'Edit Dagon' },
  )
  const editor = await waitFor(() => {
    const el = document.querySelector('[data-card-editor="Dagon"]')
    expect(el.querySelector('#card-editor-name').value).toBe('Dagon')
    return el
  })
  return { ...app, view, editor }
}

/** Opens the dropdown with id `id` and picks `option`. */
function pick(id, option) {
  fireEvent.click(document.getElementById(id))
  const popover = document.querySelector('[data-select-popover]')
  fireEvent.click(within(popover).getByRole('option', { name: option }))
}

const strikeNames = (editor) =>
  [...editor.querySelectorAll('[data-rows="strikes"] input[id$="-name"]')].map(
    (input) => input.value,
  )

describe('creature builder', () => {
  test('builds numbers from the tables and replaces the stat lines', async () => {
    const { editor, view } = await editDagon()
    fireEvent.click(within(editor).getByText('Build from tables'))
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
    expect(editor.querySelector('#card-editor-name').value).toBe('Dagon')
    expect(editor.querySelector('#card-editor-level').value).toBe('3')
    expect(editor.querySelector('#card-editor-hp').value).toBe('59')
    expect(editor.querySelector('#card-editor-description').value).toBe(
      'Keeps the shrine.',
    )
    expect(strikeNames(editor).length).toBeGreaterThan(0)
    expect(view.container.textContent).not.toContain('HP 28')
  })
})

describe('Pathbuilder import', () => {
  test('shows a plain error for text that is not an export', async () => {
    const { editor } = await editDagon()
    fireEvent.click(within(editor).getByText('Import from Pathbuilder'))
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

  test('replaces the draft with the character', async () => {
    const { editor } = await editDagon()
    fireEvent.click(within(editor).getByText('Import from Pathbuilder'))
    const modal = await waitFor(() => {
      const el = document.querySelector('[data-pathbuilder-import]')
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.input(modal.querySelector('#pathbuilder-json'), {
      target: { value: JSON.stringify(PATHBUILDER) },
    })
    fireEvent.click(document.querySelector('[data-import]'))
    await waitFor(() =>
      expect(editor.querySelector('#card-editor-name').value).toBe('Valeros'),
    )
    expect(editor.querySelector('#card-editor-class').value).toBe('Fighter')
    expect(editor.querySelector('#card-editor-level').value).toBe('1')
    expect(editor.querySelector('#card-editor-traits').value).toBe('human')
    expect(editor.querySelector('#card-editor-ac').value).toBe('18')
  })
})
