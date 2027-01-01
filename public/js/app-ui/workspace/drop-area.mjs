// The one look for a drop area in DM Tools: a 2px dashed outline in the
// theme's highlight colour, as the column frame shows when a column or
// document is dragged over it. Areas that take drops keep a transparent
// border of the same width, so lighting one up moves nothing.

/** Width of a drop area's dashed border. */
export const DROP_AREA_BORDER_WIDTH = '2px'

/**
 * The CSS `border` value for a drop area.
 *
 * @param {object} theme - `currentTheme.value`
 * @param {boolean} active - Whether something droppable is over it
 * @returns {string}
 */
export function dropAreaBorder(theme, active) {
  return `${DROP_AREA_BORDER_WIDTH} dashed ${
    active ? theme.colors.border.highlight : 'transparent'
  }`
}

/** How strongly a drop area's resting outline shows, as a share of full. */
export const DROP_AREA_HINT_STRENGTH = '40%'

/**
 * The CSS `border` value for a drop area that shows where to drop even
 * when nothing is dragged over it (the Import Tiles file drop): the same
 * dashed outline at lower strength, full strength while active.
 *
 * @param {object} theme - `currentTheme.value`
 * @param {boolean} active - Whether something droppable is over it
 * @returns {string}
 */
export function dropAreaHint(theme, active) {
  if (active) return dropAreaBorder(theme, true)
  return `${DROP_AREA_BORDER_WIDTH} dashed color-mix(in srgb, ${theme.colors.border.highlight} ${DROP_AREA_HINT_STRENGTH}, transparent)`
}
