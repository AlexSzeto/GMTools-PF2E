import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { WorkspaceShell, createWorkspace } from './workspace-shell.mjs'
import { registerColumnView } from './column-views.mjs'
import { gridPointerOver } from './card-grid.mjs'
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
  registerColumnView('test-panel', () => html`<p>not a card</p>`)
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
function fire(el, type, dataTransfer, at = {}) {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
  for (const [key, value] of Object.entries(at))
    Object.defineProperty(event, key, { value })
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

  test('a card dragged out of the grid with no drop floats where it was let go', async () => {
    const { state } = open(['A', 'B'])
    await waitFor(() => expect(card('B')).toBeTruthy())
    const dataTransfer = fakeTransfer()
    // The test DOM lays nothing out, so every box is at 0, 0, empty: the
    // grid's box is all but a point, and the pointer is outside it.
    fire(card('A'), 'dragstart', dataTransfer, { clientX: 30, clientY: 20 })
    fire(card('A'), 'dragend', dataTransfer, { clientX: 530, clientY: 420 })
    expect(order(state)).toEqual(['B'])
    expect(state.floating.value).toEqual([
      expect.objectContaining({
        id: 'test-card:A',
        position: { left: 500, top: 400 },
      }),
    ])
    const panel = await waitFor(() => {
      const el = document.querySelector('[data-floating-column="test-card:A"]')
      expect(el).toBeTruthy()
      return el
    })
    expect(panel.style.left).toBe('500px')
    expect(panel.style.top).toBe('400px')
  })

  test('a drag that ends inside the grid, is dropped, or is cancelled does not float', async () => {
    const { state } = open(['A', 'B'])
    await waitFor(() => expect(card('B')).toBeTruthy())
    const grid = document.querySelector('[data-card-grid]')
    grid.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      right: 800,
      bottom: 900,
    })
    const end = (at, dropEffect = 'none') => {
      const dataTransfer = { ...fakeTransfer(), dropEffect }
      fire(card('A'), 'dragstart', dataTransfer, { clientX: 10, clientY: 10 })
      fire(card('A'), 'dragend', dataTransfer, at)
    }
    end({ clientX: 400, clientY: 400 })
    end({ clientX: 1200, clientY: 400 }, 'move')
    end({ clientX: 0, clientY: 0 })
    expect(order(state)).toEqual(['A', 'B'])
    expect(state.floating.value).toEqual([])
  })

  test('a drop outside the grid is accepted and floats the card, so the browser does not snap it back', async () => {
    const { state } = open(['A', 'B'])
    await waitFor(() => expect(card('B')).toBeTruthy())
    const dataTransfer = fakeTransfer()
    fire(card('A'), 'dragstart', dataTransfer, { clientX: 30, clientY: 20 })
    const over = fire(document.body, 'dragover', dataTransfer, {
      clientX: 530,
      clientY: 420,
    })
    expect(over.defaultPrevented).toBe(true)
    expect(dataTransfer.dropEffect).toBe('move')
    const drop = fire(document.body, 'drop', dataTransfer, {
      clientX: 530,
      clientY: 420,
    })
    expect(drop.defaultPrevented).toBe(true)
    expect(state.floating.value).toEqual([
      expect.objectContaining({
        id: 'test-card:A',
        position: { left: 500, top: 400 },
      }),
    ])
    // The drag's end sees the accepted drop and floats nothing more.
    fire(document.body, 'dragend', dataTransfer, { clientX: 530, clientY: 420 })
    expect(state.floating.value).toHaveLength(1)
    // Once floated, a later drag over the page is not taken.
    const later = fire(document.body, 'dragover', fakeTransfer(), {
      clientX: 530,
      clientY: 420,
    })
    expect(later.defaultPrevented).toBe(false)
  })

  test('a drop target that takes the drag keeps it, and the listeners go at dragend', async () => {
    const { state } = open(['A', 'B'])
    await waitFor(() => expect(card('B')).toBeTruthy())
    const target = document.createElement('div')
    document.body.append(target)
    let taken = 0
    target.addEventListener('dragover', (event) => event.preventDefault())
    target.addEventListener('drop', (event) => {
      event.preventDefault()
      taken++
    })
    const dataTransfer = fakeTransfer()
    fire(card('A'), 'dragstart', dataTransfer, { clientX: 30, clientY: 20 })
    fire(target, 'dragover', dataTransfer, { clientX: 530, clientY: 420 })
    expect(dataTransfer.dropEffect).toBe('none')
    fire(target, 'drop', dataTransfer, { clientX: 530, clientY: 420 })
    expect(taken).toBe(1)
    expect(state.floating.value).toEqual([])
    fire(
      card('A'),
      'dragend',
      { ...dataTransfer, dropEffect: 'move' },
      {
        clientX: 530,
        clientY: 420,
      },
    )
    expect(order(state)).toEqual(['A', 'B'])
    const after = fire(document.body, 'dragover', fakeTransfer(), {
      clientX: 530,
      clientY: 420,
    })
    expect(after.defaultPrevented).toBe(false)
    target.remove()
  })

  test('a floating card moved onto the grid docks there', async () => {
    const { state } = open(['A', 'B'])
    await waitFor(() => expect(card('B')).toBeTruthy())
    state.openFloating({ kind: 'test-card', path: 'X' }, { title: 'X' })
    state.openFloating({ kind: 'test-card', path: 'Y' }, { title: 'Y' })
    state.openFloating({ kind: 'test-card', path: 'Z' }, { title: 'Z' })
    const under = { el: null }
    document.elementsFromPoint = () => (under.el ? [under.el] : [])
    const moveFloating = async (name, over) => {
      const handle = await waitFor(() => {
        const el = document.querySelector(
          `[data-floating-handle="test-card:${name}"]`,
        )
        expect(el).toBeTruthy()
        return el
      })
      under.el = over
      fireEvent.pointerDown(handle, { button: 0, clientX: 200, clientY: 150 })
      window.dispatchEvent(
        Object.assign(new Event('pointermove'), { clientX: 400, clientY: 300 }),
      )
      return () => window.dispatchEvent(new Event('pointerup'))
    }
    // Over card B: B is outlined, and the card takes B's slot.
    let release = await moveFloating(
      'X',
      card('B').querySelector('[data-plain]'),
    )
    expect(gridPointerOver.value).toEqual({ card: 'test-card:B' })
    await waitFor(() => expect(card('B').dataset.dropOver).toBe(''))
    release()
    expect(order(state)).toEqual(['A', 'X', 'B'])
    expect(gridPointerOver.value).toBe(null)
    // Over the grid's open space: last.
    release = await moveFloating(
      'Y',
      document.querySelector('[data-card-grid]'),
    )
    release()
    expect(order(state)).toEqual(['A', 'X', 'B', 'Y'])
    // Anywhere else it stays floating.
    release = await moveFloating('Z', document.body)
    release()
    expect(order(state)).toEqual(['A', 'X', 'B', 'Y'])
    expect(state.floating.value.map((p) => p.id)).toEqual(['test-card:Z'])
    delete document.elementsFromPoint
  })

  test('a floating panel that is not a card never docks into the grid', async () => {
    const { state } = open(['A'])
    await waitFor(() => expect(card('A')).toBeTruthy())
    state.openFloating({ kind: 'test-panel', path: 'p' }, { title: 'P' })
    const handle = await waitFor(() => {
      const el = document.querySelector('[data-floating-handle="test-panel:p"]')
      expect(el).toBeTruthy()
      return el
    })
    document.elementsFromPoint = () => [card('A')]
    fireEvent.pointerDown(handle, { button: 0, clientX: 200, clientY: 150 })
    window.dispatchEvent(
      Object.assign(new Event('pointermove'), { clientX: 400, clientY: 300 }),
    )
    window.dispatchEvent(new Event('pointerup'))
    expect(order(state)).toEqual(['A'])
    expect(state.floating.value.map((p) => p.id)).toEqual(['test-panel:p'])
    delete document.elementsFromPoint
  })
})
