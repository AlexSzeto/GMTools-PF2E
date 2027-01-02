import { describe, test, expect, afterEach } from 'vitest'
import { html } from 'htm/preact'
import { render, cleanup, fireEvent, waitFor } from '@testing-library/preact'
import { BoxGeometry } from 'three'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { opaque } from './map-canvas.mjs'
import { TileOrbitModal, waterForm, withWater } from './tile-orbit-modal.mjs'

afterEach(cleanup)

describe('Orbit View', () => {
  test('hands the view the orientation arrow in the primary colour at the border width', async () => {
    const made = []
    render(
      html`<${TileOrbitModal}
        tile=${{ id: 'stand', name: 'Stand', width: 1, depth: 1 }}
        onClose=${() => {}}
        loadGeometry=${async () => new BoxGeometry(1, 1, 1)}
        createView=${(canvas, geometry, color, rotation, options) => {
          made.push(options)
          return { dispose: () => geometry.dispose() }
        }}
      />`,
    )
    await waitFor(() => expect(made).toHaveLength(1))
    const theme = currentTheme.value
    expect(made[0].arrow).toEqual({
      color: opaque(theme.colors.primary.background),
      width: parseFloat(theme.border.width),
    })
  })
})

describe('Define Water', () => {
  const pool = {
    id: 'pool',
    name: 'Pool',
    width: 4,
    depth: 4,
    colors: ['#7b7b80'],
  }

  function open(tile, options = {}) {
    const views = []
    const saved = []
    const view = render(
      html`<${TileOrbitModal}
        tile=${tile}
        defineWater=${true}
        onClose=${options.onClose ?? (() => {})}
        onEdges=${options.onEdges ?? null}
        onSaved=${(info) => saved.push(info)}
        loadPalette=${async () => ({ colors: [] })}
        saveInfo=${async (id, info) => ({ id, ...info })}
        loadGeometry=${async () => {
          const geometry = new BoxGeometry(2, 1, 2)
          geometry.translate(0, 0.5, 0)
          return geometry
        }}
        createView=${(canvas, geometry, color) => {
          const made = { color, water: [] }
          views.push(made)
          return {
            water: (shown) => made.water.push(shown),
            dispose: () => geometry.dispose(),
          }
        }}
      />`,
    )
    return { view, views, saved }
  }

  test('starts off at half the model height; the slider reaches its top', async () => {
    const { views } = open(pool)
    await waitFor(() => expect(views).toHaveLength(1))
    const box = document.querySelector('[data-water-enabled]')
    expect(box.checked).toBe(false)
    const range = document.querySelector(
      '[data-water-height] input[type=range]',
    )
    expect(Number(range.max)).toBeCloseTo(1)
    expect(Number(range.value)).toBeCloseTo(0.5)
    expect(range.disabled).toBe(true)
  })

  test('the water shows on the model as it is set, and Save stores it with the extra colour', async () => {
    const { views, saved } = open(pool)
    await waitFor(() => expect(views).toHaveLength(1))
    fireEvent.click(document.querySelector('[data-water-enabled]'))
    await waitFor(() =>
      expect(views[0].water.at(-1).water).toEqual({
        enabled: true,
        height: 0.5,
      }),
    )
    const range = document.querySelector(
      '[data-water-height] input[type=range]',
    )
    fireEvent.input(range, { target: { value: '0.8' } })
    fireEvent.change(range, { target: { value: '0.8' } })
    const color = document.querySelector('[data-color-field]')
    fireEvent.change(color, { target: { value: '#2050a0' } })
    await waitFor(() =>
      expect(views[0].water.at(-1).colors).toEqual(['#7b7b80', '#2050a0']),
    )
    fireEvent.click(document.querySelector('[data-save-water]'))
    await waitFor(() => expect(saved).toHaveLength(1))
    expect(saved[0]).toMatchObject({
      id: 'pool',
      colors: ['#7b7b80', '#2050a0'],
      water: { enabled: true, height: 0.8 },
    })
  })

  test('Define Edges with unsaved water asks first', async () => {
    const switched = []
    const { views, view } = open(pool, { onEdges: () => switched.push(1) })
    await waitFor(() => expect(views).toHaveLength(1))
    fireEvent.click(document.querySelector('[data-water-enabled]'))
    fireEvent.click(document.querySelector('[data-switch-edges]'))
    await waitFor(() => expect(view.getByText('Unsaved Water')).toBeTruthy())
    fireEvent.click(view.getByText('Discard'))
    await waitFor(() => expect(switched).toEqual([1]))
  })

  test('with painted squares the water controls are disabled, and say why', async () => {
    const { views, view } = open({ ...pool, painted: [[0, 0]] })
    await waitFor(() => expect(views).toHaveLength(1))
    expect(document.querySelector('[data-water-enabled]').disabled).toBe(true)
    expect(
      document.querySelector('input[aria-label="water colour"]').disabled,
    ).toBe(true)
    expect(
      view.getByText(
        'squares are painted · remove them in Define Edges / Multicolor to add water',
      ),
    ).toBeTruthy()
  })

  test('waterForm and withWater: stored water, and water or colour only when set', () => {
    expect(waterForm(pool, 1)).toEqual({
      enabled: false,
      height: 0.5,
      color: '',
    })
    const wet = {
      ...pool,
      colors: ['#7b7b80', '#2050a0'],
      water: { enabled: false, height: 0.3 },
    }
    expect(waterForm(wet, 1)).toEqual({
      enabled: false,
      height: 0.3,
      color: '#2050a0',
    })
    // Nothing set: no water and no extra colour stored.
    expect(withWater(pool, waterForm(pool, 1))).toEqual({
      name: 'Pool',
      width: 4,
      depth: 4,
      colors: ['#7b7b80'],
    })
    // Water once stored is kept, off.
    expect(withWater(wet, waterForm(wet, 1)).water).toEqual({
      enabled: false,
      height: 0.3,
    })
  })
})
