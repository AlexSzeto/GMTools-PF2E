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
