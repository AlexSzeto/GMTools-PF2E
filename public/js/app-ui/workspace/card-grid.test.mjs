import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { WorkspaceShell, createWorkspace } from './workspace-shell.mjs'
import { registerColumnView } from './column-views.mjs'
import {
  CARD_DRAG_TYPE,
  CARD_TARGET_DRAG_TYPE,
  registerCardGrid,
  setCardGridEmptyAction,
  startCardTargetDrag,
} from './card-grid.mjs'
import { setGridKind } from './workspace-state.mjs'

// A stand-in for the browser's DataTransfer, which happy-dom lacks.
function fakeTransfer() {
  const data = new Map()
  return {
    data,
    get types() {
      return [...data.keys()]
    },
    setData: (type, value) => data.set(type, value),
    getData: (type) => data.get(type) ?? '',
    setDragImage: () => {},
    effectAllowed: 'none',
    dropEffect: 'none',
  }
}

// A card kind whose view has plain text, a link and a button.
function TestCard({ column }) {
  return html`<div data-test-card=${column.target.path}>
    <p data-plain>${column.title} text</p>
    <a href="#" data-link>a link</a>
    <button type="button" data-button>a button</button>
  </div>`
}

let onEmpty
beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{}', { status: 404 })),
  )
  registerColumnView('test-card', TestCard, { width: 350, height: 490 })
  setGridKind('test-card')
  onEmpty = vi.fn()
  setCardGridEmptyAction(onEmpty)
})

afterEach(() => {
  cleanup()
  setCardGridEmptyAction(null)
  vi.unstubAllGlobals()
})

function open(names) {
  const app = createWorkspace()
  registerCardGrid(app)
  render(html`<${WorkspaceShell} ...${app} load=${false} />`)
  for (const name of names) {
    app.state.openInGrid({ kind: 'test-card', path: name }, { title: name })
  }
  return app
}

const card = (name) =>
  document.querySelector(`[data-grid-card="test-card:${name}"]`)
const order = (state) => state.gridCards.value.map((c) => c.target.path)

// A drag event the way the browser sends it, with `dataTransfer` set (the
// testing library's drag events do not reach Preact's handlers here).
function fire(el, type, dataTransfer) {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
  el.dispatchEvent(event)
  return event
}

function drag(from, to) {
  const dataTransfer = fakeTransfer()
  fire(from, 'dragstart', dataTransfer)
  fire(to, 'dragover', dataTransfer)
  fire(to, 'drop', dataTransfer)
  fire(from, 'dragend', dataTransfer)
  return dataTransfer
}

describe('Card Grid', () => {
  test('a card dropped on another takes its slot', async () => {
    const { state } = open(['A', 'B', 'C', 'D'])
    await waitFor(() => expect(card('D')).toBeTruthy())
    const plain = card('A').querySelector('[data-plain]')
    const transfer = drag(plain, card('C'))
    expect(transfer.data.get(CARD_DRAG_TYPE)).toBe('test-card:A')
    expect(order(state)).toEqual(['B', 'C', 'A', 'D'])
    drag(card('D'), card('B'))
    expect(order(state)).toEqual(['D', 'B', 'C', 'A'])
  })

  test('the drop outline shows on the card under a dragged card, not on itself', async () => {
    open(['A', 'B'])
    await waitFor(() => expect(card('B')).toBeTruthy())
    const dataTransfer = fakeTransfer()
    fire(card('A'), 'dragstart', dataTransfer)
    fire(card('A'), 'dragover', dataTransfer)
    fire(card('B'), 'dragover', dataTransfer)
    await waitFor(() => expect(card('B').dataset.dropOver).toBe(''))
    expect(card('A').dataset.dropOver).toBeUndefined()
    expect(card('A').dataset.dragging).toBe('')
    fire(card('A'), 'dragend', dataTransfer)
    await waitFor(() => expect(card('A').dataset.dragging).toBeUndefined())
  })

  test('a card dropped on the end slot moves last', async () => {
    const { state } = open(['A', 'B', 'C'])
    await waitFor(() => expect(card('C')).toBeTruthy())
    drag(card('A'), document.querySelector('[data-grid-end]'))
    expect(order(state)).toEqual(['B', 'C', 'A'])
  })

  test('a drag that starts on a link or a button is cancelled', async () => {
    const { state } = open(['A', 'B'])
    await waitFor(() => expect(card('B')).toBeTruthy())
    for (const handle of ['[data-link]', '[data-button]']) {
      const dataTransfer = fakeTransfer()
      const event = fire(
        card('A').querySelector(handle),
        'dragstart',
        dataTransfer,
      )
      expect(event.defaultPrevented).toBe(true)
      expect(dataTransfer.data.size).toBe(0)
    }
    expect(order(state)).toEqual(['A', 'B'])
  })

  test('the end slot is a card-sized box; a click runs the empty action', async () => {
    const { state } = open([])
    state.openInGrid({ kind: 'test-card', path: 'A' })
    const end = await waitFor(() => {
      const el = document.querySelector('[data-grid-end]')
      expect(el).toBeTruthy()
      return el
    })
    expect(end.style.width).toBe('350px')
    expect(end.style.height).toBe('490px')
    fireEvent.click(end)
    expect(onEmpty).toHaveBeenCalledWith(state)
  })

  // A result dragged from a search: started off the grid, dropped on it.
  function dropTarget(name, on) {
    const dataTransfer = fakeTransfer()
    const source = document.createElement('div')
    document.body.append(source)
    source.addEventListener('dragstart', (event) =>
      startCardTargetDrag(
        event,
        { kind: 'test-card', path: name },
        { title: name, text: `[${name}](test:${name})` },
      ),
    )
    fire(source, 'dragstart', dataTransfer)
    fire(on, 'dragover', dataTransfer)
    fire(on, 'drop', dataTransfer)
    source.remove()
    return dataTransfer
  }

  test('a dragged result opens in the slot of the card it is dropped on', async () => {
    const { state } = open(['A', 'B', 'C'])
    await waitFor(() => expect(card('C')).toBeTruthy())
    const transfer = dropTarget('X', card('B'))
    expect(JSON.parse(transfer.data.get(CARD_TARGET_DRAG_TYPE))).toEqual({
      kind: 'test-card',
      path: 'X',
      title: 'X',
    })
    expect(transfer.data.get('text/plain')).toBe('[X](test:X)')
    expect(order(state)).toEqual(['A', 'X', 'B', 'C'])
    expect(state.gridCards.value[1].title).toBe('X')
  })

  test('a dragged result dropped on the end slot or open space opens last', async () => {
    const { state } = open(['A'])
    await waitFor(() => expect(card('A')).toBeTruthy())
    dropTarget('X', document.querySelector('[data-grid-end]'))
    dropTarget('Y', document.querySelector('[data-card-grid]'))
    expect(order(state)).toEqual(['A', 'X', 'Y'])
  })

  test('a dragged result already in the grid moves instead', async () => {
    const { state } = open(['A', 'B', 'C'])
    await waitFor(() => expect(card('C')).toBeTruthy())
    dropTarget('A', card('C'))
    expect(order(state)).toEqual(['B', 'C', 'A'])
    dropTarget('C', document.querySelector('[data-grid-end]'))
    expect(order(state)).toEqual(['B', 'A', 'C'])
  })
})
