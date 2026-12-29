import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { ShortcutSettings } from './shortcut-settings.mjs'
import { menuShortcuts } from './shortcuts.mjs'
import { createWorkspaceState } from './workspace-state.mjs'

let server
let calls

/** A fake /api/shortcuts that keeps one map and refuses taken combinations. */
beforeEach(() => {
  server = { 'document-search': 'Ctrl+Shift+F' }
  calls = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const entry = decodeURIComponent(url.split('/').pop())
      calls.push([init.method, entry, init.body && JSON.parse(init.body)])
      if (init.method === 'DELETE') {
        delete server[entry]
        return Response.json({ menu: { ...server } })
      }
      const { keys } = JSON.parse(init.body)
      const holder = Object.keys(server).find(
        (id) => id !== entry && server[id] === keys,
      )
      if (holder) {
        return Response.json(
          { error: `${keys} already opens ${holder}.`, entry: holder, keys },
          { status: 409 },
        )
      }
      server[entry] = keys
      return Response.json({ menu: { ...server } })
    }),
  )
  menuShortcuts.value = { ...server }
})

afterEach(() => {
  cleanup()
  menuShortcuts.value = {}
  vi.unstubAllGlobals()
})

function setup() {
  const state = createWorkspaceState()
  for (const [id, label] of [
    ['document-search', 'Document Search'],
    ['rules', 'Rules'],
    ['images', 'Images'],
  ]) {
    state.registerMenuEntry({ id, label, icon: 'plus', onClick: () => {} })
  }
  return render(html`<${ShortcutSettings} state=${state} />`)
}

const keysOf = (view, id) =>
  view.container.querySelector(`[data-shortcut-for="${id}"]`).textContent.trim()

const press = (init) =>
  fireEvent.keyDown(window, { bubbles: true, cancelable: true, ...init })

describe('Keyboard Shortcuts in Settings', () => {
  test('lists every menu entry in menu order with its combination', () => {
    const view = setup()
    expect(keysOf(view, 'document-search')).toBe('Ctrl+Shift+F')
    expect(keysOf(view, 'rules')).toBe('none')
    const labels = [
      ...view.container.querySelectorAll('[data-shortcut-for]'),
    ].map((el) => el.previousElementSibling.textContent)
    expect(labels).toEqual(['Images', 'Search Documents', 'Search Rules'])
  })

  test('Set records the next combination pressed and saves it', async () => {
    const view = setup()
    fireEvent.click(view.getByRole('button', { name: 'Set Search Rules' }))
    expect(keysOf(view, 'rules')).toBe('press keys…')
    press({ key: 'Control', ctrlKey: true })
    expect(keysOf(view, 'rules')).toBe('press keys…')
    press({ key: 'R', code: 'KeyR', ctrlKey: true, altKey: true })
    await waitFor(() => expect(keysOf(view, 'rules')).toBe('Ctrl+Alt+R'))
    expect(calls).toEqual([['PUT', 'rules', { keys: 'Ctrl+Alt+R' }]])
    expect(menuShortcuts.value.rules).toBe('Ctrl+Alt+R')
  })

  test('Escape stops recording and saves nothing', () => {
    const view = setup()
    fireEvent.click(view.getByRole('button', { name: 'Set Search Rules' }))
    press({ key: 'Escape', code: 'Escape' })
    expect(keysOf(view, 'rules')).toBe('none')
    expect(calls).toEqual([])
  })

  test('a taken combination names the entry that has it and changes nothing', async () => {
    const view = setup()
    fireEvent.click(view.getByRole('button', { name: 'Set Search Rules' }))
    press({ key: 'F', code: 'KeyF', ctrlKey: true, shiftKey: true })
    expect((await view.findByRole('alert')).textContent).toContain(
      'Ctrl+Shift+F already opens Search Documents. Clear it there first.',
    )
    expect(keysOf(view, 'rules')).toBe('none')
    expect(menuShortcuts.value).toEqual({ 'document-search': 'Ctrl+Shift+F' })
  })

  test('Clear removes the combination', async () => {
    const view = setup()
    fireEvent.click(
      view.getByRole('button', { name: 'Clear Search Documents' }),
    )
    await waitFor(() => expect(keysOf(view, 'document-search')).toBe('none'))
    expect(calls).toEqual([['DELETE', 'document-search', undefined]])
    expect(
      view.getByRole('button', { name: 'Clear Search Documents' }).disabled,
    ).toBe(true)
  })
})
