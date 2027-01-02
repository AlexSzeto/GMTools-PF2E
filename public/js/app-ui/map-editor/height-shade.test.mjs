import { describe, expect, test } from 'vitest'
import { BoxGeometry, Color, ShaderLib } from 'three'
import { brighten } from './color-palette.mjs'
import {
  createTileMaterial,
  HEIGHT_SHADE,
  heightShadeAmount,
  isUnshadedTile,
  shadeLightness,
  tileMeshes,
  SHADE_TOP,
} from './map-view.mjs'

describe('height shading', () => {
  test('lightens 20% at the table, nothing at wall height, and darkens above', () => {
    expect(HEIGHT_SHADE).toBe(0.2)
    expect(SHADE_TOP).toBe(4)
    expect(heightShadeAmount(0)).toBeCloseTo(0.2)
    expect(heightShadeAmount(2)).toBeCloseTo(0.1)
    expect(heightShadeAmount(4)).toBe(0)
    expect(heightShadeAmount(6)).toBeCloseTo(-0.1)
    // Below the table counts as the table; never past black or white.
    expect(heightShadeAmount(-1)).toBeCloseTo(0.2)
    expect(heightShadeAmount(100)).toBe(-1)
    expect(heightShadeAmount(1, 0)).toBe(0)
  })

  test("a tile material with a shade uniform shifts its lit colour's HSL lightness by height", () => {
    const shade = { value: HEIGHT_SHADE }
    const material = createTileMaterial(shade)
    const shader = {
      uniforms: {},
      vertexShader: ShaderLib.standard.vertexShader,
      fragmentShader: ShaderLib.standard.fragmentShader,
    }
    material.onBeforeCompile(shader)
    // The same object, so turning it off needs no recompile.
    expect(shader.uniforms.heightShade).toBe(shade)
    expect(shader.vertexShader).toContain('varying float vShadeY;')
    expect(shader.vertexShader).toMatch(
      /#include <project_vertex>[\s\S]*instanceMatrix \* shadeAt[\s\S]*vShadeY = \( modelMatrix \* shadeAt \)\.y;/,
    )
    expect(shader.fragmentShader).toContain('uniform float heightShade;')
    expect(shader.fragmentShader).toMatch(
      /sRGBTransferOETF\( vec4\( clamp\( outgoingLight, 0\.0, 1\.0 \), 1\.0 \) \)\.rgb;\s*float shadeBy = clamp\( heightShade \* \( 1\.0 - max\( vShadeY, 0\.0 \) \/ 4\.0 \), -1\.0, 1\.0 \);\s*float shadeL = \( max\( max\( shadeShown\.r, shadeShown\.g \), shadeShown\.b \) \+ min\( min\( shadeShown\.r, shadeShown\.g \), shadeShown\.b \) \) \* 0\.5;\s*float shadeRoom = shadeBy > 0\.0 \? 2\.0 \* \( 1\.0 - shadeL \) : 2\.0 \* shadeL;\s*float shadeToL = clamp\( shadeL \+ shadeBy \* clamp\( shadeRoom, 0\.0, 1\.0 \), 0\.0, 1\.0 \);\s*shadeShown = shadeToL \+ \( shadeShown - shadeL \) \* \( 1\.0 - abs\( 2\.0 \* shadeToL - 1\.0 \) \) \/ max\( 1\.0 - abs\( 2\.0 \* shadeL - 1\.0 \), 1e-5 \);\s*outgoingLight = sRGBTransferEOTF\( vec4\( clamp\( shadeShown, 0\.0, 1\.0 \), 1\.0 \) \)\.rgb;\s*#include <opaque_fragment>/,
    )
    expect(shader.fragmentShader).not.toContain('vec3( 1.0 ), shadeBy')
    material.dispose()
  })

  test('without one it is the plain tile material', () => {
    const material = createTileMaterial()
    expect(material.onBeforeCompile.toString()).not.toContain('heightShade')
    material.dispose()
  })

  test('tiles in the Floors category are left out, whatever the case', () => {
    expect(isUnshadedTile({ category: 'Floors' })).toBe(true)
    expect(isUnshadedTile({ category: ' floors ' })).toBe(true)
    expect(isUnshadedTile({ category: 'Walls' })).toBe(false)
    expect(isUnshadedTile({ category: 'Stairs' })).toBe(false)
    expect(isUnshadedTile({ category: 'Floor' })).toBe(false)
    expect(isUnshadedTile({})).toBe(false)
    expect(isUnshadedTile(null)).toBe(false)
  })

  test('a Floors kind is drawn with the plain material, every other with the shaded one', () => {
    const geometry = new BoxGeometry(1, 1, 1)
    const tiles = [
      { id: 'floor', category: 'Floors', width: 2, depth: 2 },
      { id: 'wall', category: 'Walls', width: 2, depth: 1 },
    ]
    const map = {
      tiles: [
        { tile: 'floor', x: 0, y: 0, rotation: 0 },
        { tile: 'wall', x: 0, y: 4, rotation: 0 },
        { tile: 'gone', x: 8, y: 0, rotation: 0 },
      ],
    }
    const shaded = createTileMaterial({ value: HEIGHT_SHADE })
    const plain = createTileMaterial()
    const drawn = (options) =>
      Object.fromEntries(
        tileMeshes({
          map,
          tiles,
          geometryFor: () => geometry,
          missingGeometry: geometry,
          ...options,
        }).map((mesh, i) => [['floor', 'wall', 'missing'][i], mesh.material]),
      )
    expect(drawn({ material: shaded, plainMaterial: plain })).toEqual({
      floor: plain,
      wall: shaded,
      missing: shaded,
    })
    // Without a plain material every kind takes the one given.
    expect(drawn({ material: shaded })).toEqual({
      floor: shaded,
      wall: shaded,
      missing: shaded,
    })
    geometry.dispose()
    shaded.dispose()
    plain.dispose()
  })

  test('a Floors tile is tinted 20 points lighter, any other tile its colour', () => {
    const geometry = new BoxGeometry(1, 1, 1)
    const material = createTileMaterial()
    const tiles = [
      {
        id: 'floor',
        category: 'Floors',
        width: 1,
        depth: 1,
        colors: ['#7b7b80'],
      },
      {
        id: 'wall',
        category: 'Walls',
        width: 1,
        depth: 1,
        colors: ['#7b7b80'],
      },
    ]
    const map = {
      tiles: [
        { tile: 'floor', x: 0, y: 0, rotation: 0 },
        { tile: 'wall', x: 2, y: 0, rotation: 0 },
      ],
    }
    const tints = tileMeshes({
      map,
      tiles,
      geometryFor: () => geometry,
      missingGeometry: geometry,
      material,
    }).map((mesh) => {
      const color = new Color()
      mesh.getColorAt(0, color)
      return `#${color.getHexString()}`
    })
    expect(tints).toEqual([brighten('#7b7b80'), '#7b7b80'])
    geometry.dispose()
    material.dispose()
  })

  test('shadeLightness lightens as Bright does, keeping hue and saturation', () => {
    const rgb = (hex) =>
      [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    const hex = (c) =>
      '#' +
      c
        .map((v) =>
          Math.round(v * 255)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('')
    for (const color of [
      '#7b7b80',
      '#2e6b3a',
      '#b0302a',
      '#1d4fa0',
      '#dac6a4',
    ]) {
      const mine = rgb(hex(shadeLightness(rgb(color), 0.2)))
      const bright = rgb(brighten(color, 20))
      mine.forEach((v, i) => expect(v).toBeCloseTo(bright[i], 1))
    }
    // HSL saturation is kept; a mix towards white would lose it.
    const hsl = (c) => {
      const max = Math.max(...c)
      const min = Math.min(...c)
      const l = (max + min) / 2
      return [l, (max - min) / (1 - Math.abs(2 * l - 1))]
    }
    const green = rgb('#2e6b3a')
    const lighter = shadeLightness(green, 0.2)
    expect(hsl(lighter)[0]).toBeCloseTo(hsl(green)[0] + 0.2)
    expect(hsl(lighter)[1]).toBeCloseTo(hsl(green)[1])
    // Darkening tapers towards black: at lightness 0.3 it is 0.6 of the step.
    const darker = shadeLightness(green, -0.2)
    expect(hsl(darker)[0]).toBeCloseTo(hsl(green)[0] - 0.2 * 2 * hsl(green)[0])
    expect(hsl(darker)[1]).toBeCloseTo(hsl(green)[1])
    // A light colour is lifted less than a mid one, a dark one darkened less.
    const tan = rgb('#dac6a4')
    const lift = (c) => hsl(shadeLightness(c, 0.2))[0] - hsl(c)[0]
    expect(lift(tan)).toBeCloseTo(0.2 * 2 * (1 - hsl(tan)[0]))
    expect(lift(tan)).toBeLessThan(lift([0.5, 0.5, 0.5]) - 0.05)
    const drop = (c) => hsl(c)[0] - hsl(shadeLightness(c, -0.2))[0]
    expect(drop([0.1, 0.1, 0.1])).toBeCloseTo(0.04)
    expect(drop([0.5, 0.5, 0.5])).toBeCloseTo(0.2)
    // Grey stays grey; white and black are the limits.
    expect(shadeLightness([0.5, 0.5, 0.5], 0.2)).toEqual([0.7, 0.7, 0.7])
    shadeLightness(rgb('#ffeecc'), 0.5).forEach((v) => expect(v).toBeCloseTo(1))
    shadeLightness(rgb('#201008'), -0.5).forEach((v) =>
      expect(v).toBeCloseTo(0),
    )
  })
})
