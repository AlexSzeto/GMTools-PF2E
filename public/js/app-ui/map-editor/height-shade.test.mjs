import { describe, expect, test } from 'vitest'
import { ShaderLib } from 'three'
import {
  createTileMaterial,
  HEIGHT_SHADE,
  heightShadeAmount,
  SHADE_TOP,
} from './map-view.mjs'

describe('height shading', () => {
  test('reaches its full strength at wall height, two inches', () => {
    expect(HEIGHT_SHADE).toBe(0.25)
    expect(SHADE_TOP).toBe(4)
    expect(heightShadeAmount(0)).toBe(0)
    expect(heightShadeAmount(2)).toBeCloseTo(0.125)
    expect(heightShadeAmount(4)).toBe(0.25)
    // Capped above wall height, and nothing below the table.
    expect(heightShadeAmount(9)).toBe(0.25)
    expect(heightShadeAmount(-1)).toBe(0)
    expect(heightShadeAmount(4, 0)).toBe(0)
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
      /pow\( max\( outgoingLight, 0\.0 \), vec3\( 1\.0 \/ 2\.2 \) \);\s*shadeShown = mix\( shadeShown, vec3\( 1\.0 \), heightShade \* clamp\( vShadeY \/ 4\.0, 0\.0, 1\.0 \) \);\s*outgoingLight = pow\( shadeShown, vec3\( 2\.2 \) \);\s*#include <opaque_fragment>/,
    )
    material.dispose()
  })

  test('without one it is the plain tile material', () => {
    const material = createTileMaterial()
    expect(material.onBeforeCompile.toString()).not.toContain('heightShade')
    material.dispose()
  })
})
