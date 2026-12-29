import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { documentsFor } from '../documents/index.mjs'
import { openDocumentSearch } from '../documents/document-search.mjs'
import { imagesFor, openImagesColumn } from '../images/index.mjs'
import { openSoundColumn, soundFor } from '../sound/index.mjs'
import { focusField, focusRequestedField } from './panel-focus.mjs'
import { menuShortcuts } from './shortcuts.mjs'
import { WorkspaceShell, createWorkspace } from './workspace-shell.mjs'

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      const path = new URL(url, 'http://localhost').pathname
      if (path.endsWith('/text-search')) {
        return Response.json({
          phrase: '',
          totalMatches: 0,
          totalDocuments: 0,
          documents: [],
        })
      }
      return Response.json([])
    }),
  )
})

afterEach(() => {
  cleanup()
  menuShortcuts.value = {}
  vi.unstubAllGlobals()
})

const CTRL_SHIFT_F = {
  key: 'F',
  code: 'KeyF',
  ctrlKey: true,
  shiftKey: true,
  bubbles: true,
  cancelable: true,
}

function shell(extensions = [documentsFor]) {
  menuShortcuts.value = { 'document-search': 'Ctrl+Shift+F' }
  const app = createWorkspace({ extensions })
  const view = render(
    html`<${WorkspaceShell} ...${app} load=${false}>
      <textarea aria-label="Elsewhere"></textarea>
    <//>`,
  )
  return { app, view }
}

describe('a panel opened or asked for again focuses its field', () => {
  test('Ctrl+Shift+F opens Search Documents with its field focused', async () => {
    const { view } = shell()
    fireEvent.keyDown(document.body, CTRL_SHIFT_F)
    const field = await view.findByLabelText('Find in documents')
    await waitFor(() => expect(document.activeElement).toBe(field))
  })

  test('asked for again, it focuses the field and keeps what is typed in it', async () => {
    const { view } = shell()
    fireEvent.keyDown(document.body, CTRL_SHIFT_F)
    const field = await view.findByLabelText('Find in documents')
    fireEvent.input(field, { target: { value: 'gaping maw' } })
    const elsewhere = view.getByLabelText('Elsewhere')
    elsewhere.focus()
    fireEvent.keyDown(elsewhere, CTRL_SHIFT_F)
    await waitFor(() => expect(document.activeElement).toBe(field))
    expect(field.value).toBe('gaping maw')
    expect(field.selectionStart).toBe('gaping maw'.length)
    expect(field.selectionEnd).toBe('gaping maw'.length)
  })

  test('typing elsewhere is left alone while nothing is opened', async () => {
    const { app, view } = shell()
    openDocumentSearch(app.state)
    await view.findByLabelText('Find in documents')
    const elsewhere = view.getByLabelText('Elsewhere')
    elsewhere.focus()
    fireEvent.input(elsewhere, { target: { value: 'notes' } })
    // A re-render of the workspace (another panel opening without focus)
    // does not send the keyboard back to the search field.
    act(() => {
      app.state.notify('saved')
    })
    expect(document.activeElement).toBe(elsewhere)
  })

  test('the Images and Audio panels focus their filter', async () => {
    const { app } = shell([documentsFor, imagesFor, soundFor])
    openImagesColumn(app.state)
    const find = (selector) =>
      waitFor(() => {
        const found = document.querySelector(selector)
        if (!found) throw new Error(`no ${selector}`)
        return found
      })
    const images = await find('#images-panel-filter')
    await waitFor(() => expect(document.activeElement).toBe(images))
    openSoundColumn(app.state)
    const audio = await find('#sound-panel-filter')
    await waitFor(() => expect(document.activeElement).toBe(audio))
    openImagesColumn(app.state)
    await waitFor(() => expect(document.activeElement).toBe(images))
  })
})

describe('focusRequestedField', () => {
  test('acts once per request, so a remounted panel does not take focus back', () => {
    const root = document.createElement('div')
    root.innerHTML = '<input data-panel-focus /><textarea></textarea>'
    document.body.append(root)
    const request = { id: 'a', nonce: 1 }
    expect(focusRequestedField(request, root)).toBe(true)
    root.querySelector('textarea').focus()
    expect(focusRequestedField(request, root)).toBe(false)
    expect(document.activeElement).toBe(root.querySelector('textarea'))
    root.remove()
  })

  test('focusField leaves a field that already has focus as it is', () => {
    const input = document.createElement('input')
    document.body.append(input)
    input.value = 'abc'
    input.focus()
    input.setSelectionRange(0, 3)
    expect(focusField(input)).toBe(false)
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 3])
    input.remove()
  })
})

describe('a modal focuses its first text field', () => {
  function withModal(component) {
    const app = createWorkspace({ builtins: false })
    app.registry.registerPanel({
      id: 'test-modal',
      title: 'Test',
      kind: 'modal',
      component,
    })
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    return { app, view }
  }

  test('skipping a checkbox, on open and when opened again', async () => {
    const { app, view } = withModal(
      () =>
        html`<input type="checkbox" aria-label="Flag" />
          <input aria-label="Name" />
          <input aria-label="Other" />`,
    )
    act(() => {
      app.registry.openPanel('test-modal')
    })
    const name = await view.findByLabelText('Name')
    await waitFor(() => expect(document.activeElement).toBe(name))
    view.getByLabelText('Other').blur()
    act(() => {
      document.body.focus()
      app.registry.openPanel('test-modal')
    })
    await waitFor(() => expect(document.activeElement).toBe(name))
  })

  test('keeps the field the modal focused itself', async () => {
    function OwnFocus() {
      useEffect(() => {
        document.getElementById('own-filter').focus()
      }, [])
      return html`<input aria-label="Name" />
        <input aria-label="Filter" id="own-filter" />`
    }
    const { app, view } = withModal(OwnFocus)
    act(() => {
      app.registry.openPanel('test-modal')
    })
    const filter = await view.findByLabelText('Filter')
    await waitFor(() => expect(document.activeElement).toBe(filter))
  })

  test('focuses a field that appears once the content loads', async () => {
    function Later() {
      const [ready, setReady] = useState(false)
      useEffect(() => {
        const timer = setTimeout(() => setReady(true), 50)
        return () => clearTimeout(timer)
      }, [])
      return ready ? html`<input aria-label="Loaded" />` : html`<p>Loading…</p>`
    }
    const { app, view } = withModal(Later)
    act(() => {
      app.registry.openPanel('test-modal')
    })
    const loaded = await view.findByLabelText('Loaded')
    await waitFor(() => expect(document.activeElement).toBe(loaded))
  })
})
