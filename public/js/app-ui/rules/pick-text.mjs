// Text that picks a value: dotted-underlined, and a click (or Enter or
// Space) opens a PillSelectPanel of its choices under it. A creature's name
// picks Normal, Elite or Weak; a spell panel's title picks its rank.
import { html } from 'htm/preact'
import { useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { PillSelectPanel } from '../../custom-ui/io/pill-select-panel.mjs'
import { useTooltipHandlers } from '../../custom-ui/overlays/tooltip.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'

function pickClass(theme) {
  return css`
    cursor: pointer;
    text-decoration: underline dotted;
    text-underline-offset: 3px;
    border-radius: ${theme.border.radius.small};
    &:hover,
    &:focus-visible {
      background: ${theme.colors.background.hover};
      outline: none;
    }
  `
}

/**
 * @param {{ value: string, options: { value: string, label: string }[],
 *   onSelect: (value: string) => void, tooltip?: string, children: any }}
 *   props - other props (`data-*`) go on the text
 */
export function PickText({
  value,
  options,
  onSelect,
  tooltip = '',
  children,
  ...rest
}) {
  const theme = currentTheme.value
  const [anchor, setAnchor] = useState(null)
  const tip = useTooltipHandlers(tooltip)
  const open = (e) => {
    if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    e.stopPropagation()
    setAnchor(e.currentTarget.getBoundingClientRect())
  }
  // In a floating panel's title, a press here must not start a move.
  const stopMove = (e) => e.stopPropagation()
  return html`<span
      role="button"
      tabindex="0"
      aria-haspopup="listbox"
      class=${pickClass(theme)}
      onClick=${open}
      onKeyDown=${open}
      onPointerDown=${stopMove}
      draggable="false"
      ...${tooltip ? tip : {}}
      ...${rest}
      >${children}</span
    >
    <${PillSelectPanel}
      anchorRect=${anchor}
      options=${options}
      value=${value}
      size="small"
      color="secondary"
      onSelect=${(next) => {
        setAnchor(null)
        onSelect(next)
      }}
      onClose=${() => setAnchor(null)}
    />`
}
