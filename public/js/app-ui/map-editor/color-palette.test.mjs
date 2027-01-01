import { afterEach, describe, expect, test, vi } from 'vitest'
import { html } from 'htm/preact'
import { cleanup, fireEvent, render } from '@testing-library/preact'
import { contextMenu } from '../workspace/context-menu.mjs'
import {
  ColorField,
  PALETTE_COLUMNS,
  SWATCH_GAP_PX,
  SWATCH_PX,
  BRIGHT_LIGHTNESS,
  brighten,
  colorTip,
  paletteMatch,
  filterPalette,
  sameHex,
  withPaletteColor,
} from './color-palette.mjs'

afterEach(() => {
  cleanup()
  contextMenu.value = null
})

const colors = [
  { label: 'Black', hex: '#000000' },
  { label: 'Blue (Basic)', hex: '#004991' },
  { label: 'Gray (Basic)', hex: '#1a1a1a' },
  { label: 'Pro Blue', hex: '#007DD6' },
  { label: 'Tough Sand', hex: '#FBEEC8' },
]

const swatches = () => [...document.querySelectorAll('[data-swatch]')]
const marked = () =>
  swatches()
    .filter((s) => s.getAttribute('aria-selected') === 'true')
    .map((s) => s.getAttribute('aria-label'))

function field(value, onChange = () => {}, palette = null) {
  render(
    html`<${ColorField}
      value=${value}
      palette=${palette}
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
      'Blue (Basic)',
      'Pro Blue',
    ])
    expect(filterPalette(colors, '#fbee').map((c) => c.label)).toEqual([
      'Tough Sand',
    ])
    expect(filterPalette(colors, '')).toBe(colors)
  })

  test('Bright adds 10 points of HSL lightness, up to white', () => {
    expect(BRIGHT_LIGHTNESS).toBe(10)
    expect(brighten('#000000')).toBe('#1a1a1a')
    expect(brighten('#ff0000')).toBe('#ff3333')
    expect(brighten('#ffffff')).toBe('#ffffff')
    expect(brighten('#f0f0f0')).toBe('#ffffff')
  })

  test('a colour matches a bright palette colour first, then a plain one', () => {
    // #1a1a1a is both Black made bright and Gray (Basic) itself.
    expect(paletteMatch(colors, '#1a1a1a')).toEqual({
      color: colors[0],
      bright: true,
    })
    expect(paletteMatch(colors, '#004991')).toEqual({
      color: colors[1],
      bright: false,
    })
    expect(paletteMatch(colors, '#123456')).toBeNull()
  })

  test("a Bright colour saved at the old 20 points is drawn at today's", () => {
    // Heavy Wall A: #7b7b80 with Bright, stored when Bright added 20.
    const wall = {
      name: 'Heavy Wall A',
      colors: ['#afafb2', '#123456'],
      paletteColors: [{ hex: '#7b7b80', bright: true }],
    }
    const drawn = withPaletteColor(wall)
    expect(drawn.colors).toEqual([brighten('#7b7b80'), '#123456'])
    expect(drawn.colors[0]).not.toBe('#afafb2')
    expect(drawn.paletteColors).toBe(wall.paletteColors)
    expect(wall.colors[0]).toBe('#afafb2')
    // Already right, plain, custom or broken: left as it is.
    const current = {
      colors: [brighten('#7b7b80')],
      paletteColors: [{ hex: '#7b7b80', bright: true }],
    }
    expect(withPaletteColor(current)).toBe(current)
    const plain = {
      colors: ['#7b7b80'],
      paletteColors: [{ hex: '#7b7b80', bright: false }],
    }
    expect(withPaletteColor(plain)).toBe(plain)
    const custom = { colors: ['#abcdef'] }
    expect(withPaletteColor(custom)).toBe(custom)
    const broken = {
      colors: ['#abcdef'],
      paletteColors: [{ hex: 'nope', bright: true }],
    }
    expect(withPaletteColor(broken)).toBe(broken)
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
    expect(onChange).toHaveBeenCalledWith('#fbeec8', {
      hex: '#fbeec8',
      bright: false,
    })
    expect(document.querySelector('[data-color-palette]')).toBeNull()
  })

  test('Bright, between the search and the grid, brightens every swatch and the pick', () => {
    const onChange = vi.fn()
    fireEvent.click(field('#004991', onChange))
    const panel = document.querySelector('[data-color-palette]')
    const order = [...panel.querySelectorAll('input, [data-palette-results]')]
    expect(order.map((e) => e.getAttribute('aria-label') ?? e.type)).toEqual([
      'search colors',
      'checkbox',
      'filament colors',
    ])
    const bright = panel.querySelector('input[type=checkbox]')
    expect(bright.checked).toBe(false)
    fireEvent.click(bright)
    expect(swatches()[0].style.background).toMatch(/#1a1a1a|rgb\(26, 26, 26\)/)
    expect(swatches()[0].getAttribute('aria-label')).toBe(
      'Black \u00b7 #1A1A1A',
    )
    fireEvent.click(swatches()[3])
    expect(onChange).toHaveBeenCalledWith(brighten('#007dd6'), {
      hex: '#007dd6',
      bright: true,
    })
  })

  test('a bright colour opens with Bright ticked and its swatch marked', () => {
    fireEvent.click(
      field(brighten('#007dd6'), () => {}, { hex: '#007dd6', bright: true }),
    )
    expect(
      document.querySelector('[data-color-palette] input[type=checkbox]')
        .checked,
    ).toBe(true)
    expect(marked()).toEqual([
      `Pro Blue \u00b7 ${brighten('#007dd6').toUpperCase()}`,
    ])
  })

  test('bright colours are checked first: Black made bright, not Gray', () => {
    fireEvent.click(field('#1a1a1a'))
    expect(marked()).toEqual(['Black \u00b7 #1A1A1A'])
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
    expect(onChange).toHaveBeenCalledWith('#abcdef', null)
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
