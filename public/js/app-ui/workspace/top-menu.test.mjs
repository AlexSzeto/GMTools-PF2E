import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { ContextMenuHost, contextMenu } from './context-menu.mjs'
import { arrangeMenu, TOP_MENU } from './menu-layout.mjs'
import { TopMenu } from './top-menu.mjs'
import { createWorkspaceState } from './workspace-state.mjs'
import { WorkspaceShell, createWorkspace } from './workspace-shell.mjs'

afterEach(() => {
  cleanup()
  contextMenu.value = null
})

const ids = [
  'panel:shortcuts',
  'panel:settings',
  'images',
  'sound',
  'rules',
  'rulebook',
  'card-grid',
  'panel:new-document',
  'new-homebrew',
  'player-display',
  'mixer',
  'initiative',
  'party',
]

function setup(extra = []) {
  const state = createWorkspaceState()
  const ran = []
  for (const id of [...ids, ...extra]) {
    state.registerMenuEntry({
      id,
      label: `label ${id}`,
      icon: 'plus',
      onClick: () => ran.push(id),
    })
  }
  const view = render(html`<${TopMenu} state=${state} /><${ContextMenuHost} />`)
  return { state, view, ran }
}

describe('the top menu', () => {
  test('Shortcuts, Settings, then the Assets, Reference and Table groups', () => {
    const { view } = setup()
    const groups = [
      ...view.container.querySelectorAll('nav button[data-menu-group]'),
    ].map((b) => b.dataset.menuGroup)
    expect(groups).toEqual(['assets', 'reference', 'table'])
    const all = [...view.container.querySelectorAll('nav button')]
    expect(all).toHaveLength(5)
    expect(all[0].textContent).toContain('label panel:shortcuts')
    expect(all[1].textContent).toContain('label panel:settings')
    expect(all[2].textContent).toContain('Assets')
    expect(all[3].textContent).toContain('Reference')
    expect(all[4].textContent).toContain('Table')
  })

  test('a group opens its entries, named as the layout says; a pick runs one', async () => {
    const { view, ran } = setup()
    fireEvent.click(
      view.container.querySelector('[data-menu-group="reference"]'),
    )
    const items = await within(document.body).findAllByRole('menuitem')
    expect(items.map((i) => i.textContent)).toEqual([
      expect.stringContaining('Search'),
      expect.stringContaining('label rulebook'),
      expect.stringContaining('Card grid'),
      expect.stringContaining('New document…'),
      expect.stringContaining('New homebrew…'),
    ])
    fireEvent.click(items[2])
    await waitFor(() => expect(ran).toEqual(['card-grid']))
    fireEvent.click(view.container.querySelector('[data-menu-group="table"]'))
    const game = await within(document.body).findAllByRole('menuitem')
    expect(game.map((i) => i.textContent)).toEqual([
      expect.stringContaining('Visuals'),
      expect.stringContaining('label mixer'),
      expect.stringContaining('label initiative'),
      expect.stringContaining('label party'),
    ])
  })

  test('an entry the layout does not place is a button of its own', () => {
    const { view } = setup(['extra'])
    const all = [...view.container.querySelectorAll('nav button')]
    expect(all).toHaveLength(6)
    expect(all[5].textContent).toContain('label extra')
  })
})

describe('arrangeMenu', () => {
  test('a group with nothing registered is left out', () => {
    const menu = arrangeMenu([{ id: 'images', label: 'Images' }], TOP_MENU)
    expect(menu.map((m) => m.group?.id ?? m.entry.id)).toEqual(['assets'])
    expect(menu[0].items.map((i) => i.label)).toEqual(['Images'])
  })
})

describe('Shortcuts and Settings', () => {
  test('each opens as a modal with its title', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 200 })),
    )
    const app = createWorkspace()
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    for (const name of ['Shortcuts', 'Settings']) {
      fireEvent.click(
        view.getByRole('button', { name: new RegExp(`${name}$`) }),
      )
      const dialog = await waitFor(() => {
        const el = document.querySelector(
          `[data-modal-panel="${name.toLowerCase()}"]`,
        )
        expect(el).toBeTruthy()
        return el
      })
      expect(dialog.closest('[role="dialog"]')?.textContent).toContain(name)
      expect(app.registry.open.value.map((p) => [p.id, p.kind])).toEqual([
        [name.toLowerCase(), 'modal'],
      ])
      app.registry.closePanel(app.registry.open.value[0].instanceId)
    }
    vi.unstubAllGlobals()
  })
})
