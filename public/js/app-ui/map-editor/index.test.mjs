import { afterEach, describe, expect, test } from 'vitest'
import { cleanup, fireEvent, render, within } from '@testing-library/preact'
import { html } from 'htm/preact'
import { ContextMenuHost, contextMenu } from '../workspace/context-menu.mjs'
import { TopMenu } from '../workspace/top-menu.mjs'
import { createWorkspaceState } from '../workspace/workspace-state.mjs'
import { mapEditorFor } from './index.mjs'

afterEach(() => {
  cleanup()
  contextMenu.value = null
})

describe('the Map Editor menu entry', () => {
  test('sits in Assets after Audio, and a pick goes to the map editor', async () => {
    const state = createWorkspaceState()
    for (const [id, label] of [
      ['images', 'Images'],
      ['sound', 'Sound'],
    ]) {
      state.registerMenuEntry({ id, label, icon: 'plus', onClick: () => {} })
    }
    const went = []
    mapEditorFor({ state, go: () => went.push('map-editor') })
    const view = render(
      html`<${TopMenu} state=${state} /><${ContextMenuHost} />`,
    )
    fireEvent.click(view.container.querySelector('[data-menu-group="assets"]'))
    const items = await within(document.body).findAllByRole('menuitem')
    expect(items.map((i) => i.textContent)).toEqual([
      expect.stringContaining('Images'),
      expect.stringContaining('Audio'),
      expect.stringContaining('Map Editor'),
    ])
    fireEvent.click(items[2])
    expect(went).toEqual(['map-editor'])
  })
})
