import { describe, test, expect, vi, afterEach } from 'vitest'
import { html } from 'htm/preact'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { render, fireEvent, waitFor, cleanup } from '@testing-library/preact'
import {
  ImportTilesModal,
  editRows,
  propRowFor,
  TILE_LIST_MAX_HEIGHT,
  triangleCount,
} from './import-tiles-modal.mjs'

// The colour fields read the filament palette from the server; here it is
// a small fixed one.
vi.mock('./palette-api.mjs', () => ({
  loadFilamentPalette: async () => ({
    name: 'Test',
    colors: [
      { label: 'Basic Black', hex: '#000000' },
      { label: 'Tough Sand', hex: '#FBEEC8' },
    ],
  }),
}))

const file = (name) => new File(['x'], name)

/** A stand-in for the browser pipeline: footprint from the name's code. */
async function readModel(f) {
  const wall = f.name.startsWith('A-')
  return {
    model: {
      geometry: null,
      width: 2,
      depth: wall ? 1 : 2,
      height: 1,
      triangles: 100,
      sourceTriangles: 500,
    },
    glb: new ArrayBuffer(8),
  }
}

function open(props = {}) {
  const view = render(html`
    <${ImportTilesModal}
      isOpen=${true}
      onClose=${() => {}}
      readModel=${readModel}
      ...${props}
    />
  `)
  const drop = (...names) =>
    fireEvent.drop(document.querySelector('[data-drop-tiles]'), {
      dataTransfer: { files: names.map(file) },
    })
  const rows = () => [...document.querySelectorAll('tr[data-row]')]
  return { view, drop, rows }
}

afterEach(cleanup)

describe('ImportTilesModal', () => {
  test('STL files become rows and other files are skipped', async () => {
    const { view, drop, rows } = open()
    drop('A-TRP-HeavyWall-v3.5.stl', 'E-TRP-RoughStoneFloor.STL', 'preview.png')
    await waitFor(() => expect(rows()).toHaveLength(2))
    expect(view.getByText(/1 file skipped/)).toBeTruthy()
    const names = rows().map(
      (row) => row.querySelector('input[aria-label="name"]').value,
    )
    expect(names).toEqual(['Heavy Wall A', 'Rough Stone Floor E'])
  })

  test('a tile already in the campaign keeps its details and says so', async () => {
    const { drop, rows } = open({
      existing: [
        {
          id: 'a-trp-heavywall-v3-5',
          name: 'Big Wall',
          set: 'TRP',
          category: 'Walls',
          colors: ['#112233'],
          owned: 7,
        },
      ],
    })
    drop('A-TRP-HeavyWall-v3.5.stl')
    await waitFor(() => expect(rows()).toHaveLength(1))
    expect(rows()[0].querySelector('input[aria-label="name"]').value).toBe(
      'Big Wall',
    )
    expect(rows()[0].querySelector('[data-notes]').textContent).toBe('replaces')
  })

  test('Save Tiles sends each row with its edits, then closes', async () => {
    const save = vi.fn(async (id, glb, info) => ({ id, ...info }))
    const onSaved = vi.fn()
    const onClose = vi.fn()
    const { view, drop, rows } = open({ save, onSaved, onClose })
    drop('A-TRP-HeavyWall-v3.5.stl', 'E-TRP-RoughStoneFloor.stl')
    await waitFor(() => expect(rows()).toHaveLength(2))

    const name = rows()[1].querySelector('input[aria-label="name"]')
    fireEvent.input(name, { target: { value: 'Rough Floor' } })
    fireEvent.change(name, { target: { value: 'Rough Floor' } })
    fireEvent.click(view.getByText('Save Tiles'))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(save.mock.calls.map(([id, , info]) => [id, info.name])).toEqual([
      ['a-trp-heavywall-v3-5', 'Heavy Wall A'],
      ['e-trp-roughstonefloor', 'Rough Floor'],
    ])
    expect(save.mock.calls[0][2]).toMatchObject({
      sourceName: 'A-TRP-HeavyWall-v3.5.stl',
      set: 'TRP',
      category: 'Walls',
      width: 2,
      depth: 1,
      colors: ['#8c8c8c'],
      owned: 1,
      triangles: 100,
      sourceTriangles: 500,
    })
    expect(onSaved).toHaveBeenCalledTimes(1)
  })

  test('a tile that fails to save keeps its row and shows why', async () => {
    const save = vi.fn(async (id, glb, info) => {
      if (id.startsWith('e-')) throw new Error('disk full')
      return { id, ...info }
    })
    const { view, drop, rows } = open({ save })
    drop('A-TRP-HeavyWall-v3.5.stl', 'E-TRP-RoughStoneFloor.stl')
    await waitFor(() => expect(rows()).toHaveLength(2))
    fireEvent.click(view.getByText('Save Tiles'))
    await waitFor(() => expect(view.getByRole('alert')).toBeTruthy())
    expect(view.getByRole('alert').textContent).toMatch(
      /1 of 2 tiles .*disk full/,
    )
    expect(rows().map((row) => row.dataset.row)).toEqual([
      'e-trp-roughstonefloor',
    ])
  })

  test('ticked rows are mass edited and the rest is disabled', async () => {
    const { drop, rows } = open()
    drop(
      'A-TRP-HeavyWall-v3.5.stl',
      'E-TRP-RoughStoneFloor.stl',
      'C-TRP-CastleFloor.stl',
    )
    await waitFor(() => expect(rows()).toHaveLength(3))
    const tick = (row) =>
      fireEvent.click(row.querySelector('input[type="checkbox"]'))
    tick(rows()[0])
    tick(rows()[1])

    const [a, b, c] = rows()
    const field = (row, label) =>
      row.querySelector(`input[aria-label="${label}"]`)
    expect(field(c, 'owned').disabled).toBe(true)
    expect(field(c, 'name').disabled).toBe(true)
    expect(c.querySelector('input[type="checkbox"]').disabled).toBe(false)
    expect(field(a, 'name').disabled).toBe(true)
    expect(field(a, 'width in half-inch squares').disabled).toBe(true)
    expect(field(a, 'owned').disabled).toBe(false)

    fireEvent.change(field(b, 'owned'), { target: { value: '4' } })
    expect(rows().map((row) => field(row, 'owned').value)).toEqual([
      '4',
      '4',
      '1',
    ])

    tick(rows()[0])
    tick(rows()[1])
    expect(field(rows()[2], 'name').disabled).toBe(false)
  })
})

const stored = (id, name, category, more = {}) => ({
  id,
  name,
  category,
  set: 'TRP',
  shape: name,
  code: 'A',
  width: 2,
  depth: 1,
  colors: ['#8c8c8c'],
  owned: 1,
  triangles: 10,
  sourceTriangles: 50,
  ...more,
})

describe('Manage Tiles', () => {
  const campaign = [
    stored('a-trp-heavywall', 'Heavy Wall', 'Walls'),
    stored('e-trp-floor', 'Rough Floor', 'Floors'),
    stored('d-trp-door', 'Door', 'Doors'),
  ]
  const manage = (props = {}) =>
    open({
      manage: true,
      existing: campaign,
      loadGeometry: async () => null,
      ...props,
    })

  test('lists the campaign tiles, and the filter hides rows', async () => {
    const { view, rows } = manage()
    await waitFor(() => expect(rows()).toHaveLength(3))
    expect(view.getByText('Manage Tiles')).toBeTruthy()
    fireEvent.input(document.querySelector('#manage-tiles-filter'), {
      target: { value: 'floor' },
    })
    expect(rows().map((row) => row.dataset.row)).toEqual(['e-trp-floor'])
  })

  test('with only, it lists just those tiles', async () => {
    const { rows } = manage({ only: ['e-trp-floor'] })
    await waitFor(() => expect(rows()).toHaveLength(1))
    expect(rows().map((row) => row.dataset.row)).toEqual(['e-trp-floor'])
  })

  test('the table scrolls inside its own box; the filter stays outside it', async () => {
    const { rows } = manage()
    await waitFor(() => expect(rows()).toHaveLength(3))
    const box = document.querySelector('[data-import-scroll]')
    expect(box.contains(document.querySelector('[data-import-table]'))).toBe(
      true,
    )
    const style = getComputedStyle(box)
    expect(style.overflowY).toBe('auto')
    // A gap between the rows and the scroll bar, as in every scrolling list.
    expect(style.paddingRight).toBe('4px')
    // min(45vh, 32rem), as the browser resolves it.
    expect(TILE_LIST_MAX_HEIGHT).toBe('min(45vh, 32rem)')
    expect(style.maxHeight).toMatch(/^min\(/)
    expect(box.contains(document.querySelector('#manage-tiles-filter'))).toBe(
      false,
    )
  })

  test('Save sends info only for the tiles that were edited', async () => {
    const saveInfo = vi.fn(async (id, info) => ({ id, ...info }))
    const save = vi.fn()
    const { view, rows } = manage({ saveInfo, save })
    await waitFor(() => expect(rows()).toHaveLength(3))
    const owned = rows()[1].querySelector('input[aria-label="owned"]')
    fireEvent.change(owned, { target: { value: '8' } })
    fireEvent.click(view.getByText('Save Tiles'))
    await waitFor(() => expect(saveInfo).toHaveBeenCalledTimes(1))
    expect(saveInfo.mock.calls[0][0]).toBe('e-trp-floor')
    expect(saveInfo.mock.calls[0][1]).toMatchObject({
      owned: 8,
      name: 'Rough Floor',
    })
    expect(saveInfo.mock.calls[0][1].id).toBeUndefined()
    expect(save).not.toHaveBeenCalled()
  })

  test('the colour field picks from the filament palette', async () => {
    const saveInfo = vi.fn(async (id, info) => ({ id, ...info }))
    const { view, rows } = manage({ saveInfo })
    await waitFor(() => expect(rows()).toHaveLength(3))
    fireEvent.click(rows()[1].querySelector('input[aria-label="colour"]'))
    await waitFor(() =>
      expect(document.querySelectorAll('[data-swatch]')).toHaveLength(2),
    )
    fireEvent.click(document.querySelector('[data-swatch="#FBEEC8"]'))
    expect(rows()[1].querySelector('input[aria-label="colour"]').value).toBe(
      '#fbeec8',
    )
    fireEvent.click(view.getByText('Save Tiles'))
    await waitFor(() => expect(saveInfo).toHaveBeenCalledTimes(1))
    expect(saveInfo.mock.calls[0][1].colors).toEqual(['#fbeec8'])
    expect(saveInfo.mock.calls[0][1].paletteColors).toEqual([
      { hex: '#fbeec8', bright: false },
    ])
  })

  test('the colour columns read Tile Color and Extra Color; Extra Color sets the second colour', async () => {
    const saveInfo = vi.fn(async (id, info) => ({ id, ...info }))
    const { view, rows } = manage({ saveInfo })
    await waitFor(() => expect(rows()).toHaveLength(3))
    const headers = [...document.querySelectorAll('[data-import-table] th')]
      .map((th) => th.textContent.trim())
      .filter(Boolean)
    expect(headers).toContain('Tile Color')
    expect(headers).toContain('Extra Color')
    expect(headers).not.toContain('Colour')
    const extra = rows()[1].querySelector('input[aria-label="extra colour"]')
    fireEvent.change(extra, { target: { value: '#2050a0' } })
    fireEvent.click(view.getByText('Save Tiles'))
    await waitFor(() => expect(saveInfo).toHaveBeenCalledTimes(1))
    expect(saveInfo.mock.calls[0][1].colors).toEqual(['#8c8c8c', '#2050a0'])
  })

  test('Delete asks first, then deletes the ticked tiles', async () => {
    const remove = vi.fn(async (id) => ({ id }))
    const onDeleted = vi.fn()
    const { view, rows } = manage({ remove, onDeleted })
    await waitFor(() => expect(rows()).toHaveLength(3))
    for (const row of [rows()[0], rows()[2]]) {
      fireEvent.click(row.querySelector('input[type="checkbox"]'))
    }
    fireEvent.click(document.querySelector('[data-delete-tiles]'))
    await waitFor(() => view.getByText(/Delete 2 tiles\?/))
    expect(remove).not.toHaveBeenCalled()
    const confirm = [...document.querySelectorAll('button')].find(
      (b) => b.textContent.trim() === 'Delete' && !b.dataset.deleteTiles,
    )
    fireEvent.click(confirm)
    await waitFor(() => expect(remove).toHaveBeenCalledTimes(2))
    expect(remove.mock.calls.map(([id]) => id)).toEqual([
      'a-trp-heavywall',
      'd-trp-door',
    ])
    await waitFor(() =>
      expect(rows().map((row) => row.dataset.row)).toEqual(['e-trp-floor']),
    )
    expect(onDeleted).toHaveBeenCalledWith(['a-trp-heavywall', 'd-trp-door'])
  })
})

describe('the row delete button', () => {
  const campaign = [
    stored('a-trp-heavywall', 'Heavy Wall', 'Walls'),
    stored('e-trp-floor', 'Rough Floor', 'Floors'),
  ]
  /** The confirming dialog's Delete, not a row's or the table's. */
  const confirmDelete = () =>
    [...document.querySelectorAll('button')].find(
      (b) =>
        b.textContent.trim() === 'Delete' &&
        !b.dataset.deleteTiles &&
        !('rowDelete' in b.dataset),
    )

  test('on a stored tile asks first: Cancel keeps it, Delete deletes it', async () => {
    const remove = vi.fn(async (id) => ({ id }))
    const onDeleted = vi.fn()
    const { view, rows } = open({
      manage: true,
      existing: campaign,
      loadGeometry: async () => null,
      remove,
      onDeleted,
    })
    await waitFor(() => expect(rows()).toHaveLength(2))
    const button = rows()[0].querySelector('[data-row-delete]')
    expect(button.getAttribute('aria-label')).toBe('delete Heavy Wall')
    fireEvent.click(button)
    await waitFor(() => view.getByText(/Delete Heavy Wall\?/))
    const cancels = [...document.querySelectorAll('button')].filter(
      (b) => b.textContent.trim() === 'Cancel',
    )
    fireEvent.click(cancels.at(-1))
    await waitFor(() =>
      expect(view.queryByText(/Delete Heavy Wall\?/)).toBeNull(),
    )
    expect(remove).not.toHaveBeenCalled()
    expect(rows()).toHaveLength(2)
    fireEvent.click(rows()[0].querySelector('[data-row-delete]'))
    await waitFor(() => view.getByText(/Delete Heavy Wall\?/))
    fireEvent.click(confirmDelete())
    await waitFor(() => expect(remove).toHaveBeenCalledWith('a-trp-heavywall'))
    await waitFor(() =>
      expect(rows().map((row) => row.dataset.row)).toEqual(['e-trp-floor']),
    )
    expect(onDeleted).toHaveBeenCalledWith(['a-trp-heavywall'])
  })

  test('on a file being imported takes the row out, asking nothing and deleting nothing', async () => {
    const remove = vi.fn()
    const { view, drop, rows } = open({ remove })
    drop('A-TRP-HeavyWall.stl', 'E-TRP-RoughFloor.stl')
    await waitFor(() => expect(rows()).toHaveLength(2))
    const button = rows()[0].querySelector('[data-row-delete]')
    expect(button.getAttribute('aria-label')).toBe(
      'remove Heavy Wall A from the import',
    )
    // Backgroundless, the icon in the primary colour.
    const primary = document.createElement('div')
    primary.style.color = currentTheme.value.colors.primary.background
    expect(button.style.color).toBe(primary.style.color)
    expect(getComputedStyle(button).backgroundColor).toMatch(
      /transparent|rgba\(0, 0, 0, 0\)/,
    )
    fireEvent.click(button)
    expect(rows()).toHaveLength(1)
    expect(view.queryByText(/\?$/)).toBeNull()
    expect(remove).not.toHaveBeenCalled()
  })
})

describe('files dropped on the library panel', () => {
  test('are read into the list when the window opens', async () => {
    const { rows } = open({
      files: [file('A-TRP-HeavyWall.stl'), file('E-TRP-RoughFloor.stl')],
    })
    await waitFor(() => expect(rows()).toHaveLength(2))
    expect(rows().map((row) => row.dataset.row)).toEqual([
      'a-trp-heavywall',
      'e-trp-roughfloor',
    ])
  })
})

describe('triangleCount', () => {
  test('reads after and before, and is blank without a count', () => {
    expect(triangleCount({ triangles: 3384, sourceTriangles: 16922 })).toBe(
      '3,384 of 16,922',
    )
    expect(triangleCount({})).toBe('')
  })
})

describe('editRows', () => {
  test('a batch edit changes only the rows it picks', () => {
    const rows = [
      { key: 'a', selected: true, info: { colors: ['#000000'], owned: 1 } },
      { key: 'b', selected: false, info: { colors: ['#000000'], owned: 1 } },
    ]
    const next = editRows(rows, (row) => row.selected, {
      colors: ['#ff0000'],
    })
    expect(next.map((row) => row.info.colors[0])).toEqual([
      '#ff0000',
      '#000000',
    ])
    expect(next[1]).toBe(rows[1])
  })

  test('a change can be worked out from each row', () => {
    const rows = [
      { key: 'a', selected: true, info: { colors: ['#000000', '#111111'] } },
      { key: 'b', selected: true, info: { colors: ['#000000'] } },
    ]
    const next = editRows(
      rows,
      (row) => row.selected,
      (info) => ({ colors: ['#ff0000', ...info.colors.slice(1)] }),
    )
    expect(next.map((row) => row.info.colors)).toEqual([
      ['#ff0000', '#111111'],
      ['#ff0000'],
    ])
  })
})

describe('Import Props', () => {
  /** A prop model 0.6 inches across and 0.4 deep: 1.2 × 0.8 squares. */
  async function readProp() {
    return {
      model: {
        geometry: null,
        width: 1,
        depth: 1,
        height: 1,
        size: { x: 0.6, y: 1, z: 0.4 },
        triangles: 100,
        sourceTriangles: 500,
      },
      glb: new ArrayBuffer(8),
    }
  }

  test('the props table has one Color column', async () => {
    const { rows } = open({
      kind: 'props',
      manage: true,
      existing: [
        {
          id: 'barrel',
          name: 'Barrel',
          category: '',
          width: 1,
          depth: 1,
          colors: ['#8c8c8c'],
          owned: 1,
          scale: 100,
        },
      ],
      loadGeometry: async () => null,
    })
    await waitFor(() => expect(rows()).toHaveLength(1))
    const headers = [
      ...document.querySelectorAll('[data-import-table] th'),
    ].map((th) => th.textContent.trim())
    expect(headers).toContain('Color')
    expect(headers).not.toContain('Colour')
    expect(headers).not.toContain('Extra Color')
  })

  test('a prop row keeps the exact footprint, an empty category and a scale of 100', () => {
    const row = propRowFor(
      file('wooden-table-long.stl'),
      { width: 1, depth: 1, size: { x: 0.6, y: 1, z: 0.4 } },
      null,
    )
    expect(row.info).toMatchObject({
      name: 'Wooden Table Long',
      category: '',
      set: '',
      width: 1.2,
      depth: 0.8,
      scale: 100,
    })
    expect(row.info.edges).toBeUndefined()
  })

  test("a re-import keeps the base rotation, and the footprint is the turned model's", () => {
    const row = propRowFor(
      file('plank.stl'),
      { width: 1, depth: 1, size: { x: 2, y: 0.5, z: 1 } },
      null,
      { id: 'plank', name: 'Plank', baseRotation: [0, 0, 90] },
    )
    expect(row.info.baseRotation).toEqual([0, 0, 90])
    // Stood on end: 0.5 inches across, 1 front to back.
    expect(row.info.width).toBe(1)
    expect(row.info.depth).toBe(2)
  })

  test('a re-import keeps the stored name, category, set, colour, owned and scale', () => {
    const row = propRowFor(
      file('barrel.stl'),
      { width: 1, depth: 1, size: { x: 0.5, y: 1, z: 0.5 } },
      null,
      {
        id: 'barrel',
        name: 'Ale Barrel',
        category: 'Tavern',
        set: 'Pack 2',
        colors: ['#112233'],
        owned: 3,
        scale: 150,
      },
    )
    expect(row.info).toMatchObject({
      name: 'Ale Barrel',
      category: 'Tavern',
      set: 'Pack 2',
      colors: ['#112233'],
      owned: 3,
      scale: 150,
      width: 1,
    })
    expect(row.replaces).toBe(true)
  })

  test('category is free text, and a scale change on a ticked row scales every ticked row and its footprint', async () => {
    const saved = []
    const view = render(html`
      <${ImportTilesModal}
        kind="props"
        isOpen=${true}
        onClose=${() => {}}
        readModel=${readProp}
        save=${async (id, glb, info) => {
          saved.push({ id, info })
          return { id, ...info }
        }}
      />
    `)
    expect(view.getByText('Import Props')).toBeTruthy()
    fireEvent.drop(document.querySelector('[data-drop-tiles]'), {
      dataTransfer: {
        files: ['barrel.stl', 'chair.stl', 'altar.stl'].map(file),
      },
    })
    const rows = () => [...document.querySelectorAll('tr[data-row]')]
    await waitFor(() => expect(rows()).toHaveLength(3))
    const field = (row, label) =>
      row.querySelector(`input[aria-label="${label}"]`)
    expect(field(rows()[0], 'category').value).toBe('')
    expect(field(rows()[0], 'width in half-inch squares')).toBeNull()
    expect(rows()[0].querySelector('[data-footprint]').textContent).toBe(
      '1 × 1',
    )

    fireEvent.change(field(rows()[0], 'category'), {
      target: { value: 'Tavern Furniture' },
    })
    expect(field(rows()[0], 'category').value).toBe('Tavern Furniture')

    for (const row of rows().slice(0, 2)) {
      fireEvent.click(row.querySelector('input[type="checkbox"]'))
    }
    expect(field(rows()[2], 'scale in percent').disabled).toBe(true)
    fireEvent.change(field(rows()[1], 'scale in percent'), {
      target: { value: '250' },
    })
    expect(rows().map((row) => field(row, 'scale in percent').value)).toEqual([
      '250',
      '250',
      '100',
    ])
    expect(
      rows().map((row) => row.querySelector('[data-footprint]').textContent),
    ).toEqual(['3 × 2', '3 × 2', '1 × 1'])

    fireEvent.click(view.getByText('Save Props'))
    await waitFor(() => expect(saved).toHaveLength(3))
    expect(saved[0].info).toMatchObject({
      category: 'Tavern Furniture',
      scale: 250,
      width: 1.2,
      depth: 0.8,
    })
  })
})
