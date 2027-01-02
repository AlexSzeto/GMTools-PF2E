import { describe, expect, test } from 'vitest'
import { BoxGeometry, Color, ShaderLib } from 'three'
import { brighten } from './color-palette.mjs'
import { createTileMaterial, HEIGHT_SHADE, tileMeshes } from './map-view.mjs'
import {
  addPaint,
  isPainted,
  PAINT_FRAGMENT,
  PAINT_VERTEX,
  paintedColor,
  paintedSquares,
  paintMask,
  paintSquare,
  withMulticolor,
} from './tile-paint.mjs'
import { DEFAULT_WATER_COLOR } from './tile-water.mjs'
import { thumbKey } from './tile-thumbs.mjs'

const mosaic = {
  id: 'mosaic',
  category: 'Other',
  width: 3,
  depth: 2,
  colors: ['#7b7b80', '#a03020'],
  painted: [
    [2, 1],
    [0, 0],
    [2, 1],
    [5, 0],
  ],
}

/** The standard shaders, changed by `material.onBeforeCompile`. */
function compiled(material) {
  const shader = {
    uniforms: {},
    vertexShader: ShaderLib.standard.vertexShader,
    fragmentShader: ShaderLib.standard.fragmentShader,
  }
  material.onBeforeCompile(shader)
  return shader
}

describe('painted squares', () => {
  test('keeps the squares inside the footprint, by row then column, none with water on', () => {
    expect(paintedSquares(mosaic)).toEqual([
      [0, 0],
      [2, 1],
    ])
    expect(
      paintedSquares({ ...mosaic, water: { enabled: true, height: 1 } }),
    ).toEqual([])
    expect(
      paintedSquares({ ...mosaic, water: { enabled: false, height: 1 } }),
    ).toHaveLength(2)
    expect(paintedSquares({ width: 2, depth: 2 })).toEqual([])
    expect(paintedSquares(null)).toEqual([])
  })

  test('the painted colour is the extra colour, the default without one, brightened on Floors', () => {
    expect(paintedColor(mosaic)).toBe('#a03020')
    expect(paintedColor({ colors: ['#7b7b80'] })).toBe(DEFAULT_WATER_COLOR)
    expect(paintedColor({ ...mosaic, category: 'Floors' })).toBe(
      brighten('#a03020'),
    )
  })

  test('the mask has one byte per square, row by row from the top', () => {
    const mask = paintMask(mosaic)
    expect([mask.image.width, mask.image.height]).toEqual([3, 2])
    expect([...mask.image.data]).toEqual([255, 0, 0, 0, 0, 255])
    expect(mask.unpackAlignment).toBe(1)
    mask.dispose()
    expect(paintMask({ ...mosaic, painted: [] })).toBeNull()
  })

  test('addPaint picks the square from the model-space point, after the height shading', () => {
    const base = createTileMaterial({ value: HEIGHT_SHADE })
    const material = addPaint(base.clone(), mosaic, '#a03020', base)
    const shader = compiled(material)
    // The height shading is still there, and the paint is added to it.
    expect(shader.uniforms.heightShade.value).toBe(HEIGHT_SHADE)
    expect(shader.vertexShader).toContain('vShadeY')
    expect(shader.vertexShader).toContain(PAINT_VERTEX)
    expect(shader.fragmentShader).toContain(PAINT_FRAGMENT)
    expect(shader.fragmentShader.indexOf(PAINT_FRAGMENT)).toBeGreaterThan(
      shader.fragmentShader.indexOf('#include <color_fragment>'),
    )
    expect(shader.uniforms.paintSize.value).toEqual([3, 2])
    expect(shader.uniforms.paintColor.value.getHexString()).toBe('a03020')
    expect(material.customProgramCacheKey()).toBe('height-shade|paint')
    material.dispose()
    base.dispose()
    // No painted squares: the material is left as it is.
    const plain = createTileMaterial()
    expect(addPaint(plain, { ...mosaic, painted: [] }, '#000000')).toBe(plain)
    expect(plain.userData.paint).toBeUndefined()
    plain.dispose()
  })

  test('the map draws a painted kind in its own material, its selected copies apart', () => {
    const geometry = new BoxGeometry(1.5, 1, 1)
    const material = createTileMaterial()
    const map = {
      tiles: [
        { tile: 'mosaic', x: 0, y: 0, rotation: 0 },
        { tile: 'mosaic', x: 4, y: 0, rotation: 0 },
        { tile: 'mosaic', x: 8, y: 0, rotation: 0 },
      ],
    }
    const draw = (options) =>
      tileMeshes({
        map,
        tiles: [mosaic],
        geometryFor: () => geometry,
        missingGeometry: geometry,
        material,
        ...options,
      })
    const meshes = draw({
      selection: new Set([1]),
      selectedColor: new Color('#ffffff'),
    })
    expect(meshes.map((mesh) => mesh.count)).toEqual([2, 1])
    expect(meshes.every((mesh) => mesh.userData.ownMaterial)).toBe(true)
    expect(meshes.every((mesh) => mesh.material !== material)).toBe(true)
    const colors = meshes.map((mesh) =>
      mesh.material.userData.paint.paintColor.value.getHexString(),
    )
    expect(colors[0]).toBe('a03020')
    // The selected copy's painted colour is tinted toward the selection.
    expect(colors[1]).not.toBe('a03020')
    for (const mesh of meshes) mesh.material.dispose()
    // Ghost tiles draw it plain, in the material given.
    const ghosts = draw({ paint: false })
    expect(ghosts).toHaveLength(1)
    expect(ghosts[0].material).toBe(material)
    expect(ghosts[0].userData.ownMaterial).toBe(false)
    geometry.dispose()
    material.dispose()
  })

  test('a thumbnail is drawn again when the painted squares or their colour change', () => {
    const keys = [
      { ...mosaic, painted: [] },
      mosaic,
      { ...mosaic, painted: [[1, 1]] },
      { ...mosaic, colors: ['#7b7b80', '#20a030'] },
    ].map((tile) => thumbKey(tile))
    expect(new Set(keys).size).toBe(4)
  })

  test('paintSquare paints or clears one square, in row then column order', () => {
    const squares = [[1, 0]]
    expect(paintSquare(squares, [0, 1], true)).toEqual([
      [1, 0],
      [0, 1],
    ])
    expect(paintSquare(squares, [0, 0], true)).toEqual([
      [0, 0],
      [1, 0],
    ])
    expect(paintSquare(squares, [1, 0], true)).toBe(squares)
    expect(paintSquare(squares, [1, 0], false)).toEqual([])
    expect(isPainted(squares, [1, 0])).toBe(true)
    expect(isPainted(squares, [0, 1])).toBe(false)
  })

  test('withMulticolor stores the squares and the extra colour only when set', () => {
    const tile = { id: 't', colors: ['#111111', '#222222'], painted: [[0, 0]] }
    expect(withMulticolor(tile, [], '')).toEqual({
      id: 't',
      colors: ['#111111'],
    })
    expect(withMulticolor(tile, [[1, 1]], '#333333')).toEqual({
      id: 't',
      colors: ['#111111', '#333333'],
      painted: [[1, 1]],
    })
  })
})
