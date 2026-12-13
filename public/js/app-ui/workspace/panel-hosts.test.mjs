import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { WorkspaceShell } from './workspace-shell.mjs'
import { createPanelRegistry } from './panel-registry.mjs'
import { createWorkspaceState } from './workspace-state.mjs'

function Notes({ text }) {
  return html`<p>${text ?? 'Note body'}</p>`
}
function Library() {
  return html`<p>Library body</p>`
}

let state
let registry

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  state = createWorkspaceState()
  registry = createPanelRegistry({ state })
  registry.registerPanel({
    id: 'notes',
    title: 'Notes',
    kind: 'floating',
    component: Notes,
    menu: true,
    icon: 'edit',
  })
  registry.registerPanel({
    id: 'library',
    title: 'Library',
    kind: 'full',
    component: Library,
    menu: true,
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const shell = () =>
  render(
    html`<${WorkspaceShell}
      state=${state}
      registry=${registry}
      load=${false}
    />`,
  )

describe('panel hosts', () => {
  test('a menu button opens a floating panel that an outside click closes', async () => {
    const view = shell()
    fireEvent.click(view.getByText('Notes'))
    await view.findByText('Note body')
    fireEvent.mouseDown(
      view.getByText('Open a document from the list on the left.'),
    )
    await waitFor(() => expect(view.queryByText('Note body')).toBe(null))
  })

  test('a click inside the panel keeps it open', async () => {
    const view = shell()
    registry.openPanel('notes')
    fireEvent.mouseDown(await view.findByText('Note body'))
    expect(view.queryByText('Note body')).not.toBe(null)
  })

  test('a pinned panel survives outside clicks and minimizes to a footer chip', async () => {
    const view = shell()
    const panel = registry.openPanel('notes', { text: 'Pinned note' })
    await view.findByText('Pinned note')
    registry.togglePin(panel.instanceId)
    fireEvent.mouseDown(document.body)
    expect(view.queryByText('Pinned note')).not.toBe(null)
    registry.minimizePanel(panel.instanceId)
    await waitFor(() => {
      const box = document.querySelector('[data-floating-panel]')
      expect(box.style.display).toBe('none')
    })
    const footer = document.querySelector('footer')
    fireEvent.click(within(footer).getByText('Notes'))
    await waitFor(() =>
      expect(
        document.querySelector('[data-floating-panel]').style.display,
      ).toBe('flex'),
    )
  })

  test('a full-sized panel covers the columns and Escape closes it', async () => {
    const view = shell()
    fireEvent.click(view.getByText('Library'))
    await view.findByText('Library body')
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(view.queryByText('Library body')).toBe(null))
  })
})
