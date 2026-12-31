import { describe, test, expect, afterEach } from 'vitest'
import { html } from 'htm/preact'
import { render, fireEvent, cleanup, waitFor } from '@testing-library/preact'
import { BoxGeometry } from 'three'
import { ContextMenuHost } from '../workspace/context-menu.mjs'
import { PropPropertiesModal } from './prop-properties-modal.mjs'
import { TileLibraryPanel } from './tile-library.mjs'

afterEach(cleanup)

const plank = {
  id: 'plank',
  name: 'Plank',
  category: 'Furniture',
  set: '',
  width: 4,
  depth: 1,
  scale: 100,
  colors: ['#8b5a2b'],
  owned: 1,
  triangles: 12,
}

/** A model 2 inches across, 0.5 up and 1 front to back. */
const model = async () => {
  const geometry = new BoxGeometry(2, 0.5, 1)
  geometry.translate(0, 0.25, 0)
  return geometry
}

/** A stand-in view that records how it is turned. */
function fakeView(turns) {
  return (canvas, geometry, color, rotation) => {
    turns.push(rotation)
    return {
      orient: (next) => turns.push(next),
      dispose: () => geometry.dispose(),
    }
  }
}

function open(prop = plank) {
  const saved = []
  const sent = []
  const closed = []
  const turns = []
  const view = render(
    html`<${PropPropertiesModal}
      prop=${prop}
      onClose=${() => closed.push(true)}
      onSaved=${(info) => saved.push(info)}
      onOrbit=${() => closed.push('orbit')}
      loadGeometry=${model}
      saveInfo=${async (id, info) => {
        sent.push({ id, info })
        return { id, ...info }
      }}
      createView=${fakeView(turns)}
    />`,
  )
  return { view, saved, sent, closed, turns }
}

describe('Edit Properties', () => {
  test('shows the model as it stands, the two turns and the scale', async () => {
    const { view, turns } = open({ ...plank, baseRotation: [0, 90, 0] })
    await waitFor(() => expect(turns).toEqual([[0, 90, 0]]))
    expect(view.getByText('Edit Properties: Plank')).toBeTruthy()
    expect(view.getByText('Rotate XY')).toBeTruthy()
    expect(view.getByText('Rotate XZ')).toBeTruthy()
    expect(document.querySelector('input[type="number"]').value).toBe('100')
  })

  test('each turn adds +90° and the preview follows; the scale does not', async () => {
    const { turns } = open()
    await waitFor(() => expect(turns.length).toBe(1))
    fireEvent.click(document.querySelector('[data-rotate="xy"]'))
    fireEvent.click(document.querySelector('[data-rotate="xy"]'))
    const scale = document.querySelector('input[type="number"]')
    fireEvent.change(scale, { target: { value: '150' } })
    expect(turns).toEqual([
      [0, 0, 0],
      [0, 0, 90],
      [0, 0, 180],
    ])
  })

  test('Save stores the rotation, the scale and the footprint as it stands', async () => {
    const { sent, saved, closed, turns } = open()
    await waitFor(() => expect(turns.length).toBe(1))
    fireEvent.click(document.querySelector('[data-rotate="xy"]'))
    fireEvent.change(document.querySelector('input[type="number"]'), {
      target: { value: '150' },
    })
    fireEvent.click(document.querySelector('[data-save-properties]'))
    await waitFor(() => expect(closed).toEqual([true]))
    expect(sent).toHaveLength(1)
    expect(sent[0].id).toBe('plank')
    expect(sent[0].info).toMatchObject({
      name: 'Plank',
      baseRotation: [0, 0, 90],
      scale: 150,
      // On end: 0.5 inches across, 1 front to back, in half-inch squares.
      width: 1,
      depth: 2,
    })
    expect(sent[0].info.id).toBeUndefined()
    expect(saved[0].baseRotation).toEqual([0, 0, 90])
  })

  test('Orbit View with unsaved changes asks first', async () => {
    const { view, closed, turns } = open()
    await waitFor(() => expect(turns.length).toBe(1))
    fireEvent.click(document.querySelector('[data-rotate="xz"]'))
    fireEvent.click(document.querySelector('[data-switch-orbit]'))
    await waitFor(() =>
      expect(view.getByText('Unsaved Properties')).toBeTruthy(),
    )
    fireEvent.click(view.getByText('Discard'))
    await waitFor(() => expect(closed).toEqual(['orbit']))
  })

  test('Orbit View with nothing changed switches at once', async () => {
    const { closed, turns } = open()
    await waitFor(() => expect(turns.length).toBe(1))
    fireEvent.click(document.querySelector('[data-switch-orbit]'))
    await waitFor(() => expect(closed).toEqual(['orbit']))
  })
})

describe('the props list', () => {
  function library() {
    const view = render(
      html`<${TileLibraryPanel}
          kind="props"
          tiles=${[plank]}
          loadGeometry=${model}
          propertiesModalProps=${{ createView: fakeView([]) }}
        />
        <${ContextMenuHost} />`,
    )
    fireEvent.contextMenu(document.querySelector('[data-prop="plank"]'), {
      clientX: 20,
      clientY: 20,
    })
    return view
  }

  test('the menu reads Orbit View, Edit Properties, then Delete', async () => {
    const view = library()
    await waitFor(() => view.getByText('Edit Properties'))
    const items = [...document.querySelectorAll('[role="menu"] button')].map(
      (b) => b.textContent.replace(/^[a-z_]+/, '').trim(),
    )
    expect(items).toEqual(['Orbit View', 'Edit Properties', 'Delete'])
  })

  test('Edit Properties opens the modal, and it switches with Orbit View both ways', async () => {
    const view = library()
    fireEvent.click(await waitFor(() => view.getByText('Edit Properties')))
    await waitFor(() =>
      expect(document.querySelector('[data-prop-properties]')).toBeTruthy(),
    )
    fireEvent.click(document.querySelector('[data-switch-orbit]'))
    await waitFor(() =>
      expect(document.querySelector('[data-tile-orbit]')).toBeTruthy(),
    )
    expect(document.querySelector('[data-prop-properties]')).toBeNull()
    expect(document.querySelector('[data-switch-edges]')).toBeNull()
    fireEvent.click(document.querySelector('[data-switch-properties]'))
    await waitFor(() =>
      expect(document.querySelector('[data-prop-properties]')).toBeTruthy(),
    )
    expect(document.querySelector('[data-tile-orbit]')).toBeNull()
  })
})
