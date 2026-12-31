import { afterEach, describe, expect, test, vi } from 'vitest'
import { html } from 'htm/preact'
import { cleanup, fireEvent, render } from '@testing-library/preact'
import { contextMenu } from '../workspace/context-menu.mjs'
import {
  ColorField,
  PALETTE_COLUMNS,
  SWATCH_GAP_PX,
  SWATCH_PX,
  colorTip,
  filterPalette,
  sameHex,
} from './color-palette.mjs'

afterEach(() => {
  cleanup()
  contextMenu.value = null
})

const colors = [
  { label: 'Basic Black', hex: '#000000' },
  { label: 'Basic Blue', hex: '#004991' },
  { label: 'High Speed Black', hex: '#000000' },
  { label: 'Pro Blue', hex: '#007DD6' },
  { label: 'Tough Sand', hex: '#FBEEC8' },
]

const swatches = () => [...document.querySelectorAll('[data-swatch]')]
const marked = () =>
  swatches()
    .filter((s) => s.getAttribute('aria-selected') === 'true')
    .map((s) => s.getAttribute('aria-label'))

function field(value, onChange = () => {}) {
  render(
    html`<${ColorField}
      value=${value}
      colors=${colors}
      onChange=${onChange}
    />`,
  )
  return document.querySelector('[data-color-field]')
}

describe('palette helpers', () => {
  test('the tooltip is "<label> · <hex>" with the middle dot', () => {
    expect(colorTip(colors[3])).toBe('Pro Blue · #007DD6')
  })

  test('colours match by RGB, whatever their case', () => {
    expect(sameHex('#fbeec8', '#FBEEC8')).toBe(true)
    expect(sameHex('#fbeec9', '#FBEEC8')).toBe(false)
    expect(sameHex('', '')).toBe(false)
  })

  test('search narrows by label or hex', () => {
    expect(filterPalette(colors, 'blue').map((c) => c.label)).toEqual([
      'Basic Blue',
      'Pro Blue',
    ])
    expect(filterPalette(colors, '#fbee').map((c) => c.label)).toEqual([
      'Tough Sand',
    ])
    expect(filterPalette(colors, '')).toBe(colors)
  })

  test('8 columns of 20px squares, 2px apart', () => {
    expect([PALETTE_COLUMNS, SWATCH_PX, SWATCH_GAP_PX]).toEqual([8, 20, 2])
  })
})

describe('ColorField', () => {
  test('a click opens the palette with the current colour marked', () => {
    const input = field('#007dd6')
    expect(document.querySelector('[data-color-palette]')).toBeNull()
    fireEvent.click(input)
    expect(swatches()).toHaveLength(5)
    expect(marked()).toEqual(['Pro Blue · #007DD6'])
  })

  test('a custom colour that is not in the palette marks nothing', () => {
    fireEvent.click(field('#123456'))
    expect(swatches()).toHaveLength(5)
    expect(marked()).toEqual([])
  })

  test('the search narrows the swatches; a pick sets the colour and closes', () => {
    const onChange = vi.fn()
    fireEvent.click(field('#000000', onChange))
    const search = document.querySelector('input[aria-label="search colors"]')
    fireEvent.input(search, { target: { value: 'sand' } })
    expect(swatches().map((s) => s.getAttribute('aria-label'))).toEqual([
      'Tough Sand · #FBEEC8',
    ])
    fireEvent.click(swatches()[0])
    expect(onChange).toHaveBeenCalledWith('#fbeec8')
    expect(document.querySelector('[data-color-palette]')).toBeNull()
  })

  test('nothing matching says so', () => {
    fireEvent.click(field('#000000'))
    const search = document.querySelector('input[aria-label="search colors"]')
    fireEvent.input(search, { target: { value: 'zzz' } })
    expect(document.querySelector('[data-palette-empty]').textContent).toBe(
      'no colors match',
    )
  })

  test('Escape closes the palette and goes no further', () => {
    const behind = vi.fn()
    document.addEventListener('keydown', behind)
    fireEvent.click(field('#000000'))
    fireEvent.keyDown(document.querySelector('[data-palette-results]'), {
      key: 'Escape',
    })
    document.removeEventListener('keydown', behind)
    expect(document.querySelector('[data-color-palette]')).toBeNull()
    expect(behind).not.toHaveBeenCalled()
  })

  test('a click outside closes the palette', () => {
    fireEvent.click(field('#000000'))
    fireEvent.mouseDown(document.body)
    expect(document.querySelector('[data-color-palette]')).toBeNull()
  })

  test('its context menu has Custom Color..., which opens the browser picker', () => {
    const input = field('#000000')
    input.showPicker = vi.fn()
    fireEvent.contextMenu(input, { clientX: 10, clientY: 20 })
    const items = contextMenu.value.items
    expect(items.map((item) => item.label)).toEqual(['Custom Color...'])
    items[0].run()
    expect(input.showPicker).toHaveBeenCalled()
  })

  test('the browser picker still sets the colour', () => {
    const onChange = vi.fn()
    const input = field('#000000', onChange)
    fireEvent.change(input, { target: { value: '#abcdef' } })
    expect(onChange).toHaveBeenCalledWith('#abcdef')
  })

  test('a palette that could not load says so', () => {
    render(
      html`<${ColorField}
        value="#000000"
        error="Could not load the filament palette: down"
        onChange=${() => {}}
      />`,
    )
    fireEvent.click(document.querySelector('[data-color-field]'))
    expect(document.querySelector('[role=alert]').textContent).toMatch(
      /filament palette/,
    )
  })
})
