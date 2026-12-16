/**
 * collapsible-panel.mjs – Controlled expand/collapse panel with a header row.
 *
 * The parent owns the expand state. The panel always renders the header;
 * content animates in/out beneath it via a CSS grid-template-rows transition.
 *
 * @param {preact.VNode} props.header    – Content rendered on the left of the header row
 * @param {preact.VNode} props.content   – Content shown when expanded
 * @param {boolean}      props.expanded  – Whether the panel is currently open
 * @param {Function}     props.onExpand  – Called when the chevron button is clicked
 * @param {string}       [props.size]    – Optional `tiny|small|medium|large`:
 *   sets the header's font size from `theme.typography.fontSize` (medium is
 *   14px), and the chevron button is one size down so it matches the text.
 *   Without it the header keeps the inherited font size and the button is
 *   `small`.
 */
import { html } from 'htm/preact'
import { styled } from '../goober-setup.mjs'
import { currentTheme, oneSizeDown } from '../theme.mjs'
import { HorizontalEdgesLayout } from '../themed-base.mjs'
import { Button } from '../io/button.mjs'

// Grid wrapper: transitioning grid-template-rows is the cleanest way to
// animate height from 0 to auto without a fixed max-height hack.
const ContentWrapper = styled('div')`
  display: grid;
  transition: grid-template-rows 0.2s ease;
  overflow: hidden;
`
ContentWrapper.className = 'collapsible-panel-content'

// Inner div must have min-height: 0 for the grid collapse to work correctly.
const ContentInner = styled('div')`
  min-height: 0;
`
ContentInner.className = 'collapsible-panel-inner'

export function CollapsiblePanel({
  header,
  content,
  expanded,
  onExpand,
  size,
}) {
  const fontSize = size ? currentTheme.value.typography.fontSize[size] : null
  return html`
    <div>
      <${HorizontalEdgesLayout}>
        <div style=${fontSize ? { fontSize } : undefined}>${header}</div>
        <${Button}
          type="button"
          size=${size ? oneSizeDown(size) : 'small'}
          color="transparent"
          icon=${expanded ? 'chevron-down' : 'chevron-right'}
          aria-expanded=${expanded ? 'true' : 'false'}
          aria-label=${typeof header === 'string' ? header : undefined}
          onClick=${onExpand}
        />
      </${HorizontalEdgesLayout}>
      <${ContentWrapper} style=${{ gridTemplateRows: expanded ? '1fr' : '0fr' }}>
        <${ContentInner}>${content}</${ContentInner}>
      </${ContentWrapper}>
    </div>
  `
}
