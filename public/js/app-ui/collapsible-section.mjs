/**
 * A section that opens and closes under its title, drawn for GMTools: the
 * title is a full-width transparent button (the theme's rounded background
 * on hover) with a chevron, and the section itself has no background, no
 * outline and no pin. The parent owns whether it is open.
 */
import { html } from 'htm/preact'
import { styled } from '../custom-ui/goober-setup.mjs'
import { Button } from '../custom-ui/io/button.mjs'

// The title reads from the left, as a heading does.
const Section = styled('div')`
  & > .collapsible-section-title > button {
    justify-content: flex-start;
  }
  & > .collapsible-section-title > button > .text-span {
    text-align: left;
  }
`
Section.className = 'collapsible-section'

// Animating grid rows from 0fr to 1fr opens it without a fixed height.
const Body = styled('div')`
  display: grid;
  transition: grid-template-rows 0.2s ease;
  overflow: hidden;
  & > div {
    min-height: 0;
  }
`
Body.className = 'collapsible-section-body'

/**
 * @param {{
 *   heading: string,
 *   open: boolean,
 *   onToggle: () => void,
 *   size?: 'tiny'|'small'|'medium'|'large',
 *   children?: any,
 * }} props - `size` is the title button's (default small); the rest of the
 *   props go on the section.
 */
export function CollapsibleSection({
  heading,
  open,
  onToggle,
  size = 'small',
  children,
  ...rest
}) {
  return html`<${Section} ...${rest}>
    <div class="collapsible-section-title">
      <${Button}
        type="button"
        size=${size}
        widthScale="full"
        color="transparent"
        icon=${open ? 'chevron-down' : 'chevron-right'}
        aria-expanded=${open ? 'true' : 'false'}
        onClick=${onToggle}
        >${heading}<//
      >
    </div>
    <${Body}
      style=${{ gridTemplateRows: open ? '1fr' : '0fr' }}
      inert=${!open}
      data-open=${open ? 'true' : 'false'}
    >
      <div>${children}</div>
    <//>
  <//>`
}
