/**
 * The map's north compass (Alex, 2027-01-01): a round badge pinned to the
 * bottom-left corner of the map area, holding an arrow that points at map
 * north and a single upright "N" past its tip, in the theme's title font.
 * The badge stays in the corner; the arrow turns as the view turns (Shift+R)
 * or tilts.
 */
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { opaque } from './map-canvas.mjs'

/** The badge's size, in pixels. */
const COMPASS_PX = 56

/** How far from the middle the "N" sits, in the badge's radii. */
const LETTER_RADIUS = 0.42

function compassClass(theme) {
  return css`
    position: absolute;
    left: ${theme.spacing.medium.padding};
    bottom: ${theme.spacing.medium.padding};
    width: ${COMPASS_PX}px;
    height: ${COMPASS_PX}px;
    border-radius: 50%;
    background: ${theme.colors.background.secondary};
    pointer-events: none;
    & > svg {
      display: block;
      width: 100%;
      height: 100%;
    }
  `
}

/**
 * @param {{ view: { northAngle: () => number, onCameraChange: (listener: () => void) => () => void } | null }} props
 *   - the map view (map-view.mjs); nothing shows until it is made
 */
export function MapCompass({ view }) {
  const [, setTick] = useState(0)
  useEffect(() => view?.onCameraChange(() => setTick((n) => n + 1)), [view])
  if (!view) return null
  const theme = currentTheme.value
  const angle = view.northAngle()
  const radians = (angle * Math.PI) / 180
  const ink = opaque(theme.colors.text.secondary)
  const font = theme.typography.headingFontFamily ?? theme.typography.fontFamily
  return html`<div
    class=${compassClass(theme)}
    data-north-compass=${String(angle)}
    aria-hidden="true"
  >
    <svg viewBox="-1 -1 2 2">
      <g transform=${`rotate(${angle})`} data-compass-arrow>
        ${[
          [0, 0.6, 0, 0],
          [0, 0, -0.16, 0.18],
          [0, 0, 0.16, 0.18],
        ].map(
          ([x1, y1, x2, y2]) =>
            html`<line
              x1=${x1}
              y1=${y1}
              x2=${x2}
              y2=${y2}
              stroke=${ink}
              stroke-width=${theme.border.width}
              stroke-linecap="round"
              vector-effect="non-scaling-stroke"
            />`,
        )}
      </g>
      <text
        x=${LETTER_RADIUS * Math.sin(radians)}
        y=${-LETTER_RADIUS * Math.cos(radians)}
        text-anchor="middle"
        dominant-baseline="central"
        font-size="0.42"
        font-weight=${theme.typography.fontWeight.bold}
        font-family=${font}
        fill=${ink}
      >
        N
      </text>
    </svg>
  </div>`
}
