// A breadcrumb trail: the places followed inside one panel, the last being
// the one shown. Every crumb but the last is a link back to it, with "›"
// between them; a trail of one shows nothing. The Rulebook and documents
// share it.
import { html } from 'htm/preact'
import { css } from '../custom-ui/goober-setup.mjs'
import { currentTheme } from '../custom-ui/theme.mjs'

function crumbsClass(theme) {
  return css`
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: ${theme.spacing.small.gap};
    font-size: ${theme.typography.fontSize.small};
    color: ${theme.colors.text.secondary};
    & button {
      display: inline;
      border: none;
      background: none;
      padding: 0;
      cursor: pointer;
      font: inherit;
      color: ${theme.colors.primary.background};
    }
    & button:hover {
      color: ${theme.colors.primary.hover};
      text-decoration: underline;
    }
    & [aria-current] {
      color: ${theme.colors.text.primary};
    }
  `
}

/**
 * @param {{ trail: string[], nameOf: (key: string) => string,
 *   onPick: (key: string) => void, label: string }} props - `trail` holds
 *   the keys followed, `nameOf` names one; other props go on the `nav`
 */
export function BreadcrumbTrail({ trail, nameOf, onPick, label, ...rest }) {
  if (trail.length < 2) return null
  const theme = currentTheme.value
  return html`<nav class=${crumbsClass(theme)} aria-label=${label} ...${rest}>
    ${trail.map((key, index) => {
      const last = index === trail.length - 1
      return html`${index > 0 && html`<span aria-hidden="true">›</span>`}
      ${
        last
          ? html`<span aria-current="page" data-crumb=${key}
              >${nameOf(key)}</span
            >`
          : html`<button
              type="button"
              data-crumb=${key}
              onClick=${() => onPick(key)}
            >
              ${nameOf(key)}
            </button>`
      }`
    })}
  </nav>`
}
