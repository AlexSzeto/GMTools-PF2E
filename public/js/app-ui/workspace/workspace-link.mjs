// A link to a target: left-click views it, right-click lists its actions.
import { html } from 'htm/preact'
import { styled } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { showContextMenu } from './context-menu.mjs'
import { linkActions } from './link-actions.mjs'
import { targetId } from './workspace-state.mjs'

const DefaultLink = styled('button')`
  display: inline;
  border: none;
  background: none;
  padding: 0;
  cursor: pointer;
  font: inherit;
  color: ${() => currentTheme.value.colors.primary.background};
  /* A theme whose links match its text (Parchment) sets \`linkUnderline:
     'dotted'\`: links then carry the initiative track's condition underline,
     dotted in the secondary text colour, solid on hover. */
  ${() => linkUnderline(currentTheme.value)}
  &:hover {
    color: ${() => currentTheme.value.colors.primary.hover};
    text-decoration: underline;
    text-decoration-style: solid;
    text-decoration-color: currentColor;
  }
`

/** The resting underline a theme asks links for, as CSS ('' for none). */
export function linkUnderline(theme) {
  if (theme.linkUnderline !== 'dotted') return ''
  return `text-decoration: underline;
    text-decoration-style: dotted;
    text-decoration-color: ${theme.colors.text.secondary};
    text-underline-offset: 2px;`
}

/**
 * @param {object} props
 * @param {{ kind: string, path: string }} props.target
 * @param {'document'|'beside'} [props.placement='beside'] - Where viewing opens it
 * @param {string} [props.title] - Column title when viewed
 * @param {string} [props.after] - Id of the column the link is in; a new
 *   column opens right after it
 * @param {any} [props.as] - Element or component to render (default: a link-styled button)
 * @param {object} [props.links] - Link model (defaults to the app's)
 * @param {() => void} [props.afterView] - Called after a click has viewed the
 *   target (a heading link scrolls the opened document to its heading)
 * @param {string} [props.place] - Where the link is drawn ('sidebar'), for
 *   actions listed in one place only
 */
export function WorkspaceLink({
  target,
  placement = 'beside',
  title,
  after,
  as = DefaultLink,
  links = linkActions,
  afterView,
  place,
  children,
  ...rest
}) {
  const onClick = (event) => {
    event.preventDefault()
    links.viewTarget(target, { placement, title, after })
    afterView?.()
  }
  const onContextMenu = (event) => {
    event.preventDefault()
    showContextMenu({
      x: event.clientX,
      y: event.clientY,
      items: links.getLinkActions(target, { place }),
    })
  }
  return html`
    <${as}
      data-target=${targetId(target)}
      onClick=${onClick}
      onContextMenu=${onContextMenu}
      ...${rest}
      >${children}<//
    >
  `
}
