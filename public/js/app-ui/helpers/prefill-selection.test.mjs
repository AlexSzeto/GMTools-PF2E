import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { createWorkspace } from '../workspace/workspace-shell.mjs'
import { helpers } from './helper-registry.mjs'
import { helpersFor } from './index.mjs'
import { registerEditorTarget } from './editor-targets.mjs'
import { LinkHelperPanel } from './link-helper-panel.mjs'
import { SoundPanel } from '../sound/sound-panel.mjs'
import { RulesSearch } from '../rules/rules-search.mjs'
import { rulesFor } from '../rules/index.mjs'

/** A stand-in editor with "Old Ruk" selected in "The party met Old Ruk.". */
function selectedEditor(id, start = 14, end = 21) {
  const textarea = {
    value: 'The party met Old Ruk.',
    selectionStart: start,
    selectionEnd: end,
  }
  return registerEditorTarget(id, { path: 's.md', textarea: () => textarea })
}

/** A panel registry that records what is opened. */
function recordingRegistry() {
  const opened = []
  return {
    opened,
    registerPanel: () => {},
    openPanel: (id, props) => opened.push({ id, props }),
  }
}

let requests

beforeEach(() => {
  requests = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      const u = new URL(url, 'http://localhost')
      requests.push(u)
      if (u.pathname === '/api/campaign/documents/search')
        return Response.json([
          { path: 'npcs/ruk.md', label: 'Old Ruk', type: 'character' },
        ])
      if (u.pathname === '/api/campaign/audio')
        return Response.json([
          {
            path: 'forge.mp3',
            name: 'forge',
            label: 'Old Ruk’s Forge',
            kind: 'music',
            type: 'town',
            tags: [],
          },
          {
            path: 'rain.ogg',
            name: 'rain',
            label: 'Rain',
            kind: 'ambience',
            type: '',
            tags: [],
          },
        ])
      if (u.pathname === '/api/cards') return Response.json([])
      return Response.json({}, { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  helpers.value = []
  vi.unstubAllGlobals()
})

describe('helpers that open a picker pass the selected text', () => {
  test('Insert Image, Insert Audio and Link to Document get it as their query', () => {
    const { state } = createWorkspace()
    const registry = recordingRegistry()
    helpersFor({ state, registry })
    const forget = selectedEditor('editor-prefill')
    for (const id of ['insert-image', 'insert-audio', 'link-document']) {
      helpers.value
        .find((helper) => helper.id === id)
        .run({ editor: 'editor-prefill', registry })
    }
    forget()
    expect(registry.opened).toEqual([
      {
        id: 'image-helper',
        props: { target: 'editor-prefill', query: 'Old Ruk' },
      },
      {
        id: 'audio-helper',
        props: { target: 'editor-prefill', query: 'Old Ruk' },
      },
      {
        id: 'link-helper',
        props: { target: 'editor-prefill', query: 'Old Ruk' },
      },
    ])
  })

  test('Link to Rules or a Homebrew gets it too, and nothing selected is empty', () => {
    const { state } = createWorkspace()
    const registry = recordingRegistry()
    rulesFor({ state, registry })
    const link = helpers.value.find((helper) => helper.id === 'link-rules')
    const forget = selectedEditor('editor-rules')
    link.run({ editor: 'editor-rules', registry })
    forget()
    const forgetEmpty = selectedEditor('editor-empty', 4, 4)
    link.run({ editor: 'editor-empty', registry })
    forgetEmpty()
    expect(registry.opened.map((o) => o.props)).toEqual([
      { target: 'editor-rules', query: 'Old Ruk' },
      { target: 'editor-empty', query: '' },
    ])
  })
})

describe('pickers start from the query', () => {
  test('Link to Document searches for it at once', async () => {
    const view = render(
      html`<${LinkHelperPanel}
        target="none"
        close=${() => {}}
        delay=${0}
        query="Old Ruk"
      />`,
    )
    expect(view.getByLabelText('Find a document').value).toBe('Old Ruk')
    await view.findByRole('list', { name: 'Documents found' })
    const search = requests.find(
      (u) => u.pathname === '/api/campaign/documents/search',
    )
    expect(search.searchParams.get('q')).toBe('Old Ruk')
  })

  test('the Audio panel filters by it', async () => {
    const view = render(
      html`<${SoundPanel} onPick=${() => {}} initialFilter="old ruk" />`,
    )
    await view.findByText('Old Ruk’s Forge')
    expect(view.getByLabelText('Filter').value).toBe('old ruk')
    expect(view.queryByText('Rain')).toBe(null)
  })

  test('the rules search searches for it', async () => {
    const search = vi.fn(async () => ({ results: [], total: 0 }))
    const view = render(
      html`<${RulesSearch}
        onChoose=${() => {}}
        search=${search}
        delay=${0}
        initialQuery="fireball"
      />`,
    )
    expect(view.getByDisplayValue('fireball')).toBeTruthy()
    await waitFor(() => expect(search).toHaveBeenCalled())
    expect(search.mock.calls[0][0]).toMatchObject({ q: 'fireball' })
  })
})
