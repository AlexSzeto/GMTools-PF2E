import { describe, test, expect, afterEach } from 'vitest'
import { html } from 'htm/preact'
import { render, fireEvent, cleanup } from '@testing-library/preact'
import { DockedColumn } from './columns.mjs'
import { MIN_COLUMN_WIDTH } from './workspace-state.mjs'

afterEach(cleanup)

describe('DockedColumn', () => {
  test('shows its title and body, and its bar resizes it, never below the minimum', () => {
    const widths = []
    const view = render(
      html`<${DockedColumn}
        title="Tiles"
        width=${400}
        onResize=${(w) => widths.push(w)}
        >body text<//
      >`,
    )
    expect(view.getByText('Tiles')).toBeTruthy()
    expect(view.getByText('body text')).toBeTruthy()
    const bar = view.getByRole('separator')
    fireEvent.pointerDown(bar, { clientX: 400 })
    fireEvent.pointerMove(window, { clientX: 460 })
    fireEvent.pointerMove(window, { clientX: 0 })
    fireEvent.pointerUp(window)
    fireEvent.pointerMove(window, { clientX: 500 })
    expect(widths).toEqual([460, MIN_COLUMN_WIDTH])
  })
})

describe('DockedColumn on the right', () => {
  test('its bar is on its left edge and dragging left widens it', () => {
    const widths = []
    const view = render(
      html`<${DockedColumn}
        title="Maps"
        side="right"
        width=${400}
        onResize=${(w) => widths.push(w)}
        >body<//
      >`,
    )
    const bar = view.getByRole('separator')
    expect(bar.nextElementSibling?.matches('[data-docked-column]')).toBe(true)
    fireEvent.pointerDown(bar, { clientX: 500 })
    fireEvent.pointerMove(window, { clientX: 450 })
    fireEvent.pointerUp(window)
    expect(widths).toEqual([450])
  })
})
