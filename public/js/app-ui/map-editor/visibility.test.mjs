import { describe, expect, test } from 'vitest'
import {
  layerHidden,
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
  test('props and labels show, edges are off, by default', () => {
    expect(savedVisibility(storage())).toEqual({
      edges: false,
      props: true,
      labels: true,
    })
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
    ).toEqual({ edges: false, props: false, labels: true })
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

describe('layerHidden', () => {
  test('only the Props and Labels layers can be hidden', () => {
    const none = { edges: false, props: false, labels: false }
    expect(layerHidden('props', none)).toBe(true)
    expect(layerHidden('labels', none)).toBe(true)
    expect(layerHidden('tiles', none)).toBe(false)
    expect(layerHidden('props', { ...none, props: true })).toBe(false)
  })
})
