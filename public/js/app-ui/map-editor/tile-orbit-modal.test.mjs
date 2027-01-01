import { describe, test, expect, afterEach } from 'vitest'
import { html } from 'htm/preact'
import { render, cleanup, waitFor } from '@testing-library/preact'
import { BoxGeometry } from 'three'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { opaque } from './map-canvas.mjs'
import { TileOrbitModal } from './tile-orbit-modal.mjs'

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
