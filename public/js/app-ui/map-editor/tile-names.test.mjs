import { describe, test, expect } from 'vitest'
import { categoryFor, parseTileFileName, tileIdFor } from './tile-names.mjs'

describe('parseTileFileName', () => {
  test('reads code, set, shape and version from an OpenLOCK name', () => {
    expect(parseTileFileName('A-TRP-HeavyWall-v3.5.stl')).toEqual({
      id: 'a-trp-heavywall-v3-5',
      sourceName: 'A-TRP-HeavyWall-v3.5.stl',
      name: 'Heavy Wall A',
      code: 'A',
      set: 'TRP',
      shape: 'Heavy Wall',
      version: '3.5',
      category: 'Walls',
      recognized: true,
    })
  })

  test('a name with no set or version still gives its code and shape', () => {
    const tile = parseTileFileName('folder/E-QuarryFloor.STL')
    expect([tile.code, tile.set, tile.shape, tile.category]).toEqual([
      'E',
      '',
      'Quarry Floor',
      'Floors',
    ])
    expect(tile.sourceName).toBe('E-QuarryFloor.STL')
  })

  test('shapes land in their categories', () => {
    const category = (name) => parseTileFileName(name).category
    expect(category('A-TRP-Wooden-Door-Wall.stl')).toBe('Doors')
    expect(category('A-TRP-Heavy-Arch.stl')).toBe('Doors')
    expect(category('E-TRP-Cavern-Tiles-Stairs.stl')).toBe('Stairs')
    expect(category('IL-Cnr-StoneBar.stl')).toBe('Corners')
    expect(category('Col-L-TRP-Heavy.stl')).toBe('Columns')
    expect(category('IIS-QuarryWall-v.1.0.stl')).toBe('Walls')
    expect(category('U-TRP-RoughStoneFloor.stl')).toBe('Floors')
    expect(category('Q-Dragon-Statue.stl')).toBe('Other')
  })

  test('a name with no dash is kept but not recognized', () => {
    const tile = parseTileFileName('MysteryPiece.stl')
    expect(tile.recognized).toBe(false)
    expect([tile.code, tile.set, tile.shape]).toEqual(['', '', 'Mystery Piece'])
    expect(tile.id).toBe('mysterypiece')
  })
})

describe('tileIdFor and categoryFor', () => {
  test('ids are slugs of the file stem', () => {
    expect(tileIdFor('E-B-TRP-RuinedRoughStoneFloor (1).stl')).toBe(
      'e-b-trp-ruinedroughstonefloor-1',
    )
  })

  test('long words match their plurals, short ones only exactly', () => {
    expect(categoryFor('Corners')).toBe('Corners')
    expect(categoryFor('Barrel')).toBe('Other')
  })
})
