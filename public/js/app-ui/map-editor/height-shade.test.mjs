import { describe, expect, test } from 'vitest'
import { ShaderLib } from 'three'
import {
  createTileMaterial,
  HEIGHT_SHADE,
  heightShadeAmount,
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

  test('a tile material with a shade uniform mixes its lit colour towards white by height', () => {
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
      /pow\( max\( outgoingLight, 0\.0 \), vec3\( 1\.0 \/ 2\.2 \) \);\s*float shadeBy = clamp\( heightShade \* \( 1\.0 - max\( vShadeY, 0\.0 \) \/ 4\.0 \), -1\.0, 1\.0 \);\s*shadeShown = shadeBy >= 0\.0 \? mix\( shadeShown, vec3\( 1\.0 \), shadeBy \) : mix\( shadeShown, vec3\( 0\.0 \), -shadeBy \);\s*outgoingLight = pow\( shadeShown, vec3\( 2\.2 \) \);\s*#include <opaque_fragment>/,
    )
    material.dispose()
  })

  test('without one it is the plain tile material', () => {
    const material = createTileMaterial()
    expect(material.onBeforeCompile.toString()).not.toContain('heightShade')
    material.dispose()
  })
})
