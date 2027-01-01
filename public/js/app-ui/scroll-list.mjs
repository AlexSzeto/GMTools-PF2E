/**
 * The style of a list that scrolls inside its own box (Alex, 2026-12-31): it
 * scrolls up and down, and keeps a small gap between its rightmost items and
 * the scroll bar, so they never touch it. Every scrolling item list in a
 * panel or modal uses it; `public/js/scrolling-list-gap.test.mjs` checks.
 *
 * Interpolate it into the list's `css` rule after any `padding` shorthand
 * there, which would otherwise reset the right padding:
 *
 * @example
 * css`
 *   padding: 0;
 *   ${scrollingList(theme)}
 * `
 *
 * @param {object} theme - the current theme
 * @returns {string} CSS declarations
 */
export function scrollingList(theme) {
  return `
    overflow-y: auto;
    padding-right: ${theme.spacing.small.padding};
  `
}
