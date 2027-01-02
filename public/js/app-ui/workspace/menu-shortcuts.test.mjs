import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { documentsFor } from '../documents/index.mjs'
import { contextMenu } from './context-menu.mjs'
import { menuEntriesInOrder } from './menu-layout.mjs'
import {
  entryForCombo,
  loadMenuShortcuts,
  menuShortcuts,
  runMenuShortcut,
} from './shortcuts.mjs'
import { MAP_EDITOR_ENTRIES } from '../map-editor/map-editor-menu.mjs'
import { MAP_EDITOR_MENU_ENTRIES } from '../../shared/shortcut-pages.mjs'
import { WorkspaceShell, createWorkspace } from './workspace-shell.mjs'

afterEach(() => {
  cleanup()
  contextMenu.value = null
  menuShortcuts.value = {}
  vi.unstubAllGlobals()
})

const CTRL_SHIFT_F = {
  key: 'F',
  code: 'KeyF',
  ctrlKey: true,
  shiftKey: true,
}

function shell() {
  menuShortcuts.value = { 'document-search': 'Ctrl+Shift+F' }
  const app = createWorkspace({ extensions: [documentsFor] })
  const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
  return { app, view }
}

describe('menu shortcuts', () => {
  test('Ctrl+Shift+F opens Search Documents from anywhere', async () => {
    const { view } = shell()
    const event = new KeyboardEvent('keydown', {
      ...CTRL_SHIFT_F,
      bubbles: true,
      cancelable: true,
    })
    document.body.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    expect(await view.findByLabelText('Find in documents')).toBeTruthy()
  })

  test('a combination nothing is bound to does nothing', () => {
    const { app } = shell()
    const event = new KeyboardEvent('keydown', {
      ...CTRL_SHIFT_F,
      key: 'G',
      code: 'KeyG',
      bubbles: true,
      cancelable: true,
    })
    document.body.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
    expect(app.state.floating.value).toEqual([])
  })

  test('the Reference menu shows Ctrl+Shift+F beside Search Documents', async () => {
    const { view } = shell()
    fireEvent.click(
      view.container.querySelector('[data-menu-group="reference"]'),
    )
    const item = await view.findByRole('menuitem', { name: /Search Documents/ })
    expect(item.querySelector('[data-shortcut]').textContent).toBe(
      'Ctrl+Shift+F',
    )
    const other = view.getByRole('menuitem', { name: /New Document/ })
    expect(other.querySelector('[data-shortcut]')).toBeNull()
  })

  test('the Shortcuts modal lists the combination with the entry it opens', async () => {
    const { app } = shell()
    app.registry.openPanel('shortcuts')
    await waitFor(() => {
      const terms = [...document.querySelectorAll('dt')].map(
        (dt) => dt.textContent,
      )
      expect(terms).toContain('Ctrl+Shift+F')
    })
    const term = [...document.querySelectorAll('dt')].find(
      (dt) => dt.textContent === 'Ctrl+Shift+F',
    )
    expect(term.nextElementSibling.textContent).toBe('Search Documents')
  })
})

describe('runMenuShortcut', () => {
  test("with two pages' entries on one combination, each page runs its own", () => {
    const ran = []
    const page = (id) => ({
      menuEntries: { value: [{ id, onClick: () => ran.push(id) }] },
    })
    const menu = { rules: 'Alt+R', 'layer:tiles': 'Alt+R' }
    const press = () =>
      new KeyboardEvent('keydown', { key: 'r', code: 'KeyR', altKey: true })
    expect(runMenuShortcut(press(), page('layer:tiles'), menu)).toBe(true)
    expect(runMenuShortcut(press(), page('rules'), menu)).toBe(true)
    expect(ran).toEqual(['layer:tiles', 'rules'])
  })

  test("the map editor's entry ids match the shared list the server checks", () => {
    expect(MAP_EDITOR_ENTRIES.map((e) => e.id)).toEqual([
      ...MAP_EDITOR_MENU_ENTRIES,
    ])
  })

  const state = (ran) => ({
    menuEntries: { value: [{ id: 'rules', onClick: () => ran.push('rules') }] },
  })
  const press = (extra = {}) => ({
    key: 'r',
    code: 'KeyR',
    altKey: true,
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
    ...extra,
  })

  test('runs the bound entry once, not on the repeats of a held key', () => {
    const ran = []
    expect(runMenuShortcut(press(), state(ran), { rules: 'Alt+R' })).toBe(true)
    expect(
      runMenuShortcut(press({ repeat: true }), state(ran), { rules: 'Alt+R' }),
    ).toBe(false)
    expect(ran).toEqual(['rules'])
  })

  test('leaves keys something else handled', () => {
    const ran = []
    runMenuShortcut(press({ defaultPrevented: true }), state(ran), {
      rules: 'Alt+R',
    })
    expect(ran).toEqual([])
  })

  test('does nothing for an entry that is not registered', () => {
    const ran = []
    expect(
      runMenuShortcut(
        press(),
        { menuEntries: { value: [] } },
        { rules: 'Alt+R' },
      ),
    ).toBe(false)
  })
})

describe('loading and lookup', () => {
  test('loads the bindings the server lists', async () => {
    await loadMenuShortcuts(async () =>
      Response.json({ menu: { rules: 'Alt+R' } }),
    )
    expect(menuShortcuts.value).toEqual({ rules: 'Alt+R' })
    expect(entryForCombo('Alt+R')).toBe('rules')
    expect(entryForCombo('Alt+S')).toBeNull()
  })

  test('keeps none when the server does not answer', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await loadMenuShortcuts(async () => new Response('', { status: 500 }))
    expect(menuShortcuts.value).toEqual({})
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  test('menu entries in menu order carry the label the menu gives them', () => {
    const entries = [
      { id: 'rules', label: 'Rules' },
      { id: 'document-search', label: 'Document Search' },
      { id: 'panel:shortcuts', label: 'Shortcuts' },
    ]
    expect(
      menuEntriesInOrder(entries).map((e) => [e.id, e.label, e.group]),
    ).toEqual([
      ['panel:shortcuts', 'Shortcuts', undefined],
      ['document-search', 'Search Documents', 'Reference'],
      ['rules', 'Search Rules', 'Reference'],
    ])
  })
})
