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
  lightnessStep,
  colorTip,
  drawnColor,
  filterPalette,
  isFloorsTile,
  sameHex,
  withBaseColor,
  withDrawnColor,
} from './color-palette.mjs'

afterEach(() => {
  cleanup()
  contextMenu.value = null
})

const colors = [
  { label: 'Black', hex: '#000000' },
  { label: 'Blue (Basic)', hex: '#004991' },
  { label: 'Gray (Basic)', hex: '#333333' },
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
      'Blue (Basic)',
      'Pro Blue',
    ])
    expect(filterPalette(colors, '#fbee').map((c) => c.label)).toEqual([
      'Tough Sand',
    ])
    expect(filterPalette(colors, '')).toBe(colors)
  })

  test('lightnessStep: the full step up to mid lightness, tapering to none at white (and black)', () => {
    expect(lightnessStep(0.3, 0.2)).toBeCloseTo(0.5)
    expect(lightnessStep(0.5, 0.2)).toBeCloseTo(0.7)
    expect(lightnessStep(0.75, 0.2)).toBeCloseTo(0.85)
    expect(lightnessStep(1, 0.2)).toBe(1)
    expect(lightnessStep(0.75, -0.2)).toBeCloseTo(0.55)
    expect(lightnessStep(0.25, -0.2)).toBeCloseTo(0.15)
    expect(lightnessStep(0, -0.2)).toBe(0)
    expect(lightnessStep(0.9, 1)).toBeCloseTo(1)
    expect(lightnessStep(0.1, -1)).toBeCloseTo(0)
  })

  test('brighten adds 20 points of HSL lightness up to mid lightness, less on light colours', () => {
    expect(BRIGHT_LIGHTNESS).toBe(20)
    expect(brighten('#000000')).toBe('#333333')
    expect(brighten('#ff0000')).toBe('#ff6666')
    expect(brighten('#ffffff')).toBe('#ffffff')
    expect(brighten('#f0f0f0')).toBe('#f6f6f6')
    // Alex's example, rgb(218, 198, 164): it went to #f7f3ed, almost white.
    expect(brighten('#dac6a4')).toBe('#e9ddc8')
  })

  test('a stored colour is read as its base palette colour, Bright dropped', () => {
    // Heavy Wall A: #7b7b80 stored brightened, when the palette had Bright.
    const wall = {
      name: 'Heavy Wall A',
      colors: ['#959599', '#123456'],
      paletteColors: [{ hex: '#7B7B80', bright: true }],
    }
    const base = withBaseColor(wall)
    expect(base.colors).toEqual(['#7b7b80', '#123456'])
    expect(base.paletteColors).toEqual([{ hex: '#7b7b80', bright: false }])
    expect(wall.colors[0]).toBe('#959599')
    // A plain palette colour with a stale colour takes the palette's.
    expect(
      withBaseColor({
        colors: ['#000000'],
        paletteColors: [{ hex: '#7b7b80', bright: false }],
      }).colors,
    ).toEqual(['#7b7b80'])
    // Already plain, custom or broken: left as it is.
    const plain = {
      colors: ['#7b7b80'],
      paletteColors: [{ hex: '#7b7b80', bright: false }],
    }
    expect(withBaseColor(plain)).toBe(plain)
    const custom = { colors: ['#abcdef'] }
    expect(withBaseColor(custom)).toBe(custom)
    const broken = {
      colors: ['#abcdef'],
      paletteColors: [{ hex: 'nope', bright: true }],
    }
    expect(withBaseColor(broken)).toBe(broken)
  })

  test('Floors tiles are drawn 20 points lighter, other tiles as they are', () => {
    expect(isFloorsTile({ category: ' FLOORS ' })).toBe(true)
    expect(isFloorsTile({ category: 'Walls' })).toBe(false)
    expect(drawnColor({ category: 'Floors', colors: ['#7b7b80'] })).toBe(
      brighten('#7b7b80'),
    )
    expect(drawnColor({ category: 'Walls', colors: ['#7b7b80'] })).toBe(
      '#7b7b80',
    )
    expect(drawnColor({ category: 'Walls' })).toBe('#8c8c8c')
    expect(drawnColor({ category: 'Floors' }, '#000000')).toBe('#333333')
    // A Floors tile stored brightened with Bright comes out the same as
    // before, brightened once.
    const floor = withBaseColor({
      category: 'Floors',
      colors: [brighten('#7b7b80')],
      paletteColors: [{ hex: '#7b7b80', bright: true }],
    })
    expect(drawnColor(floor)).toBe(brighten('#7b7b80'))
    expect(withDrawnColor(floor).colors).toEqual([brighten('#7b7b80')])
    const wall = { category: 'Walls', colors: ['#7b7b80'] }
    expect(withDrawnColor(wall)).toBe(wall)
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

  test('the palette has no Bright option: a pick is the palette colour', () => {
    const onChange = vi.fn()
    fireEvent.click(field('#004991', onChange))
    const panel = document.querySelector('[data-color-palette]')
    expect(panel.querySelector('input[type=checkbox]')).toBeNull()
    expect(panel.textContent).not.toContain('Bright')
    expect(swatches()[0].getAttribute('aria-label')).toBe(
      'Black \u00b7 #000000',
    )
    fireEvent.click(swatches()[3])
    expect(onChange).toHaveBeenCalledWith('#007dd6', {
      hex: '#007dd6',
      bright: false,
    })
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
