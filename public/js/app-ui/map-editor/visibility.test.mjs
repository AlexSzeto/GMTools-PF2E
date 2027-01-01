import { describe, expect, test } from 'vitest'
import {
  layerHidden,
  propNameLabels,
  VISIBILITY_ITEMS,
  OLD_SHOW_EDGES_KEY,
  savedVisibility,
  VISIBILITY_KEY,
  visibleMap,
} from './visibility.mjs'

function storage(values = {}) {
  const kept = { ...values }
  return {
    getItem: (key) => kept[key] ?? null,
    setItem: (key, value) => {
      kept[key] = value
    },
  }
}

describe('savedVisibility', () => {
  test('props and labels show, edges and prop names are off, by default', () => {
    expect(savedVisibility(storage())).toEqual({
      edges: false,
      props: true,
      propNames: false,
      labels: true,
    })
  })

  test('a kept Prop Names choice comes back', () => {
    expect(
      savedVisibility(
        storage({ [VISIBILITY_KEY]: JSON.stringify({ propNames: true }) }),
      ).propNames,
    ).toBe(true)
  })

  test('the panel lists Edges, Props, Prop Names and Labels', () => {
    expect(VISIBILITY_ITEMS.map((item) => item.label)).toEqual([
      'Edges',
      'Props',
      'Prop Names',
      'Labels',
    ])
  })

  test('edges follow the old Show Edges choice until set', () => {
    expect(
      savedVisibility(storage({ [OLD_SHOW_EDGES_KEY]: 'true' })).edges,
    ).toBe(true)
    expect(
      savedVisibility(
        storage({
          [OLD_SHOW_EDGES_KEY]: 'true',
          [VISIBILITY_KEY]: JSON.stringify({ edges: false, props: false }),
        }),
      ),
    ).toEqual({ edges: false, props: false, propNames: false, labels: true })
  })

  test('a value that is not JSON gives the defaults', () => {
    expect(savedVisibility(storage({ [VISIBILITY_KEY]: '{oops' })).props).toBe(
      true,
    )
  })
})

describe('visibleMap', () => {
  const map = {
    name: 'Hall',
    tiles: [{ tile: 'a', x: 0, y: 0, rotation: 0 }],
    props: [{ prop: 'p', x: 1, y: 1, rotation: 0 }],
    labels: [{ x: 1, y: 1, text: 'Gate', font: 'header' }],
  }
  test('the same map while everything shows', () => {
    expect(visibleMap(map, { edges: false, props: true, labels: true })).toBe(
      map,
    )
  })
  test('without hidden props or labels, tiles kept', () => {
    const shown = visibleMap(map, { edges: true, props: false, labels: false })
    expect(shown.props).toEqual([])
    expect(shown.labels).toEqual([])
    expect(shown.tiles).toBe(map.tiles)
  })
})

describe('prop names', () => {
  const library = [
    { id: 'desk', name: 'Partner Desk' },
    { id: 'bed', name: 'Bed' },
  ]
  const map = {
    name: 'Hall',
    tiles: [],
    props: [
      { prop: 'desk', x: 2, y: 3, rotation: 45 },
      { prop: 'gone', x: 5, y: 5, rotation: 0 },
      { prop: 'bed', x: 7.5, y: 1, rotation: 0 },
    ],
    labels: [{ x: 1, y: 1, text: 'Gate', font: 'header' }],
  }
  const all = { edges: false, props: true, labels: true }

  test("each placed prop's name, in the content font, where it stands; a missing prop has none", () => {
    expect(propNameLabels(map, library)).toEqual([
      { x: 2, y: 3, text: 'Partner Desk', font: 'content', propName: true },
      { x: 7.5, y: 1, text: 'Bed', font: 'content', propName: true },
    ])
  })

  test('show after the map labels only while Prop Names is on', () => {
    expect(visibleMap(map, { ...all, propNames: false }, library)).toBe(map)
    const shown = visibleMap(map, { ...all, propNames: true }, library)
    expect(shown.labels.map((label) => label.text)).toEqual([
      'Gate',
      'Partner Desk',
      'Bed',
    ])
    // The map itself keeps only its own label.
    expect(map.labels).toHaveLength(1)
  })

  test('show with Labels hidden', () => {
    const shown = visibleMap(
      map,
      { edges: false, props: true, labels: false, propNames: true },
      library,
    )
    expect(shown.labels.map((label) => label.text)).toEqual([
      'Partner Desk',
      'Bed',
    ])
  })

  test('hide while Props are hidden', () => {
    const shown = visibleMap(
      map,
      { edges: false, props: false, labels: true, propNames: true },
      library,
    )
    expect(shown.labels.map((label) => label.text)).toEqual(['Gate'])
    expect(shown.props).toEqual([])
  })
})

describe('layerHidden', () => {
  test('only the Props and Labels layers can be hidden', () => {
    const none = { edges: false, props: false, labels: false }
    expect(layerHidden('props', none)).toBe(true)
    expect(layerHidden('labels', none)).toBe(true)
    expect(layerHidden('tiles', none)).toBe(false)
    expect(layerHidden('props', { ...none, props: true })).toBe(false)
  })
})
