import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { documentsFor } from './index.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { contextMenu } from '../workspace/context-menu.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'

let files

beforeEach(() => {
  files = { 'iga.md': '# Iga\n\nA dwarf priest.\n' }
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
      const path = u.searchParams.get('path')
      if (u.pathname === '/api/campaign/documents/content') {
        if (init.method === 'PUT') {
          files[path] = init.body
          return Response.json({ path, label: 'Iga', version: 'v2' })
        }
        return new Response(files[path], { headers: { ETag: '"v1"' } })
      }
      if (u.pathname === '/api/campaign/documents/history') {
        return Response.json([])
      }
      return Response.json({}, { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  contextMenu.value = null
  vi.unstubAllGlobals()
})

async function open() {
  const app = createWorkspace({ extensions: [documentsFor] })
  const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
  app.state.openColumn({ kind: 'document', path: 'iga.md' }, { title: 'Iga' })
  await view.findByText('A dwarf priest.')
  return { ...app, view }
}

/** Opens the actions menu and returns its item labels. */
async function openMenu(view) {
  fireEvent.click(view.getByRole('button', { name: 'Document actions' }))
  await view.findByRole('menu')
  return contextMenu.value.items.map((item) => item.label)
}

describe('document actions', () => {
  test('the action row holds only Favorite and the actions menu button', async () => {
    const { view } = await open()
    const row = document.querySelector('[data-document-actions]')
    const buttons = [...row.querySelectorAll('button')]
    expect(buttons).toHaveLength(2)
    // The Favorite button is an icon only, named for assistive technology.
    expect(buttons[0].getAttribute('aria-label')).toBe('Favorite')
    expect(buttons[0].textContent.trim()).toBe('favorite')
    const menuButton = view.getByRole('button', { name: 'Document actions' })
    expect(buttons[1]).toBe(menuButton)
    // An icon only: no label beside the menu icon.
    expect(menuButton.textContent.trim()).toBe('menu')
  })

  test('the menu opens under the button, right edges lined up', async () => {
    const { view } = await open()
    const button = view.getByRole('button', { name: 'Document actions' })
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue({
      left: 568,
      right: 600,
      top: 10,
      bottom: 42,
      width: 32,
      height: 32,
    })
    fireEvent.click(button)
    const gap = parseFloat(currentTheme.value.spacing.small.gap)
    expect(gap).toBeGreaterThan(0)
    expect(contextMenu.value).toMatchObject({
      x: 600,
      y: 42 + gap,
      align: 'right',
    })
  })

  test('the menu lists Edit, Link names and History…', async () => {
    const { view } = await open()
    expect(await openMenu(view)).toEqual(['Edit', 'Link names', 'History…'])
  })

  test('Edit opens the editor and the menu then offers Done editing', async () => {
    const { view } = await open()
    await openMenu(view)
    fireEvent.click(view.getByRole('menuitem', { name: /Edit$/ }))
    expect(view.getByLabelText('Document markdown').value).toBe(
      '# Iga\n\nA dwarf priest.\n',
    )
    expect(await openMenu(view)).toEqual([
      'Done editing',
      'Link names',
      'History…',
    ])
    fireEvent.click(view.getByRole('menuitem', { name: /Done editing$/ }))
    await waitFor(() =>
      expect(view.queryByLabelText('Document markdown')).toBeNull(),
    )
  })

  test('Link names and History… open their panels', async () => {
    const { view, registry } = await open()
    const openPanel = vi.spyOn(registry, 'openPanel')
    await openMenu(view)
    fireEvent.click(view.getByRole('menuitem', { name: /Link names$/ }))
    expect(openPanel).toHaveBeenLastCalledWith(
      'name-linking',
      { path: 'iga.md', title: 'Link known names in Iga' },
      { key: 'iga.md' },
    )
    await openMenu(view)
    fireEvent.click(view.getByRole('menuitem', { name: /History…$/ }))
    expect(openPanel).toHaveBeenLastCalledWith(
      'document-history',
      { path: 'iga.md', title: 'History of Iga' },
      { key: 'iga.md' },
    )
    expect(
      await view.findByText(/keeps a version of this document/),
    ).toBeTruthy()
  })

  test('right-clicking the column body shows only Close panel', async () => {
    const { view } = await open()
    fireEvent.contextMenu(
      view.container.querySelector('[data-column-handle="document:iga.md"]'),
    )
    expect(contextMenu.value.items.map((item) => item.label)).toEqual([
      'Close panel',
    ])
  })
})
