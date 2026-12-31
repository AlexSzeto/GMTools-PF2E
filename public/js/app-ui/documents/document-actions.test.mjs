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
  fireEvent.click(view.getByRole('button', { name: 'document actions' }))
  await view.findByRole('menu')
  return contextMenu.value.items.map((item) => item.label)
}

describe('document actions', () => {
  test('Favorite and the menu sit in the header, between split and close', async () => {
    const { view } = await open()
    const header = document.querySelector(
      '[data-column-handle="document:iga.md"]',
    )
    const buttons = [...header.querySelectorAll('button')]
    const menuButton = view.getByRole('button', { name: 'document actions' })
    expect(buttons.map((b) => b.textContent.trim())).toEqual([
      expect.any(String), // float
      expect.any(String), // split
      'favorite',
      'menu',
      expect.any(String), // close
    ])
    expect(buttons[0].hasAttribute('data-float-button')).toBe(true)
    expect(buttons[1].hasAttribute('data-split-button')).toBe(true)
    // The Favorite button is an icon only, named for assistive technology.
    expect(buttons[2].getAttribute('aria-label')).toBe('Favorite')
    expect(buttons[3]).toBe(menuButton)
    expect(buttons[4].hasAttribute('data-close-button')).toBe(true)
    // Nothing is left at the top of the document itself.
    const body = document.querySelector('[data-document-view]')
    expect(body.querySelector('[data-panel-actions]')).toBeNull()
    expect(body.contains(menuButton)).toBe(false)
  })

  test('a floating document has them between Dock and Close', async () => {
    const { state, view } = await open()
    state.floatColumn('document:iga.md')
    const header = await waitFor(() => {
      const found = document.querySelector('[data-floating-handle]')
      expect(found).not.toBeNull()
      return found
    })
    await waitFor(() =>
      expect(header.querySelectorAll('button')).toHaveLength(4),
    )
    const buttons = [...header.querySelectorAll('button')]
    expect(buttons[0].hasAttribute('data-dock-button')).toBe(true)
    expect(buttons[1].getAttribute('aria-label')).toBe('Favorite')
    expect(buttons[2]).toBe(
      view.getByRole('button', { name: 'document actions' }),
    )
    expect(buttons[3].getAttribute('aria-label')).toBe('Close')
  })

  test('a floated document keeps its text once the closed column is forgotten', async () => {
    const { state, view } = await open()
    state.floatColumn('document:iga.md')
    // The session saves and forgets documents no panel shows, after a save.
    await new Promise((resolve) => setTimeout(resolve, 50))
    // Anything that draws the panel again (here the document list) reads the
    // session afresh.
    state.documents.value = [...state.documents.value]
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(
      document.querySelector('[data-floating-column="document:iga.md"]')
        ?.textContent,
    ).toContain('A dwarf priest.')
    expect(view.queryByText('Loading…')).toBeNull()
  })

  test('a locked layout keeps Favorite and the menu in the header', async () => {
    const { state, view } = await open()
    state.campaignLayout.value = { id: 'l1', name: 'Default', locked: true }
    const header = document.querySelector(
      '[data-column-handle="document:iga.md"]',
    )
    await waitFor(() =>
      expect(header.querySelector('[data-close-button]')).toBeNull(),
    )
    const buttons = [...header.querySelectorAll('button')]
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Favorite',
      'document actions',
    ])
    expect(view.getByRole('button', { name: 'document actions' })).toBe(
      buttons[1],
    )
  })

  test('the menu opens under the button, right edges lined up', async () => {
    const { view } = await open()
    const button = view.getByRole('button', { name: 'document actions' })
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
    expect(await openMenu(view)).toEqual(['Edit', 'Link Names', 'History…'])
  })

  test('Edit opens the editor and the menu then offers Done editing', async () => {
    const { view } = await open()
    await openMenu(view)
    fireEvent.click(view.getByRole('menuitem', { name: /Edit$/ }))
    expect(view.getByLabelText('Document markdown').value).toBe(
      '# Iga\n\nA dwarf priest.\n',
    )
    expect(await openMenu(view)).toEqual([
      'Done Editing',
      'Link Names',
      'History…',
    ])
    fireEvent.click(view.getByRole('menuitem', { name: /Done Editing$/ }))
    await waitFor(() =>
      expect(view.queryByLabelText('Document markdown')).toBeNull(),
    )
  })

  test('Link Names and History… open their panels', async () => {
    const { view, registry } = await open()
    const openPanel = vi.spyOn(registry, 'openPanel')
    await openMenu(view)
    fireEvent.click(view.getByRole('menuitem', { name: /Link Names$/ }))
    expect(openPanel).toHaveBeenLastCalledWith(
      'name-linking',
      { path: 'iga.md', title: 'Link Known Names in Iga' },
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
      'Close Panel',
    ])
  })
})
