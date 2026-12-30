import { afterEach, describe, expect, test } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/preact'
import { html } from 'htm/preact'
import { FileBrowser, readDocumentsCollapsed } from './file-browser.mjs'
import { createWorkspaceState } from './workspace-state.mjs'

afterEach(cleanup)

/** A storage that keeps strings in memory, as localStorage does. */
function memoryStorage() {
  const items = new Map()
  return {
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => items.set(key, String(value)),
  }
}

function setup(storage) {
  const state = createWorkspaceState()
  state.upsertDocument({ path: 'notes.md', label: 'Notes' })
  const view = render(
    html`<${FileBrowser} state=${state} storage=${storage} />`,
  )
  return view
}

describe('collapsing the documents list', () => {
  test('the button hides the filter and the list, and brings them back', () => {
    const storage = memoryStorage()
    const view = setup(storage)
    const side = view.container.querySelector('[data-documents-list]')
    const button = side.querySelector('[data-collapse-documents]')
    expect(button.getAttribute('aria-label')).toBe(
      'collapse the documents list',
    )
    expect(view.getByText('Notes')).toBeTruthy()

    fireEvent.click(button)
    expect(side.hasAttribute('data-collapsed')).toBe(true)
    expect(side.querySelector('input')).toBeNull()
    expect(view.queryByText('Notes')).toBeNull()
    const expand = side.querySelector('[data-collapse-documents]')
    expect(expand.getAttribute('aria-label')).toBe('expand the documents list')
    expect(expand.getAttribute('aria-expanded')).toBe('false')
    expect(readDocumentsCollapsed(storage)).toBe(true)

    fireEvent.click(expand)
    expect(side.hasAttribute('data-collapsed')).toBe(false)
    expect(side.querySelector('input')).toBeTruthy()
    expect(view.getByText('Notes')).toBeTruthy()
    expect(readDocumentsCollapsed(storage)).toBe(false)
  })

  test('the choice is kept for the next visit', () => {
    const storage = memoryStorage()
    fireEvent.click(
      setup(storage).container.querySelector('[data-collapse-documents]'),
    )
    cleanup()
    const again = setup(storage)
    expect(
      again.container
        .querySelector('[data-documents-list]')
        .hasAttribute('data-collapsed'),
    ).toBe(true)
  })

  test('a storage that fails is ignored', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    const view = setup(broken)
    fireEvent.click(view.container.querySelector('[data-collapse-documents]'))
    expect(
      view.container
        .querySelector('[data-documents-list]')
        .hasAttribute('data-collapsed'),
    ).toBe(true)
  })
})

describe('the gap beside the scrollbar', () => {
  // jsdom lays nothing out, so the list's heights are set by hand.
  function sized(scrollHeight, clientHeight) {
    const proto = HTMLElement.prototype
    const saved = {
      scrollHeight: Object.getOwnPropertyDescriptor(proto, 'scrollHeight'),
      clientHeight: Object.getOwnPropertyDescriptor(proto, 'clientHeight'),
    }
    Object.defineProperty(proto, 'scrollHeight', {
      configurable: true,
      get() {
        return this.hasAttribute('data-documents-scroll') ? scrollHeight : 0
      },
    })
    Object.defineProperty(proto, 'clientHeight', {
      configurable: true,
      get() {
        return this.hasAttribute('data-documents-scroll') ? clientHeight : 0
      },
    })
    return () => {
      for (const [key, descriptor] of Object.entries(saved)) {
        if (descriptor) Object.defineProperty(proto, key, descriptor)
        else delete proto[key]
      }
    }
  }

  test('a list taller than the sidebar gets 4px of right padding', () => {
    const restore = sized(900, 300)
    try {
      const view = setup(memoryStorage())
      const area = view.container.querySelector('[data-documents-scroll]')
      expect(area.hasAttribute('data-scrolls')).toBe(true)
      expect(getComputedStyle(area).paddingRight).toBe('4px')
    } finally {
      restore()
    }
  })

  test('a list that fits gets no padding', () => {
    const restore = sized(300, 300)
    try {
      const view = setup(memoryStorage())
      const area = view.container.querySelector('[data-documents-scroll]')
      expect(area.hasAttribute('data-scrolls')).toBe(false)
      expect(getComputedStyle(area).paddingRight).not.toBe('4px')
    } finally {
      restore()
    }
  })
})

describe('open documents in the list', () => {
  test('rows sit 1px apart, so adjacent open highlights stay separate', () => {
    const view = setup(memoryStorage())
    const row = view.getByText('Notes').closest('button')
    const list = row.closest('ul')
    expect(list.getAttribute('aria-label')).toBe('Uncategorized')
    const style = getComputedStyle(list)
    expect(style.display).toBe('flex')
    expect(style.flexDirection).toBe('column')
    expect(style.rowGap || style.gap).toBe('1px')
  })
})
