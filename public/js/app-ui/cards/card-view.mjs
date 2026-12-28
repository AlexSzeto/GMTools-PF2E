// The card column view: one reference card as a stat block, reloaded when
// a card is saved or deleted anywhere, with its card actions. A creature's
// name picks an Elite or Weak adjustment, carried in the panel's target.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { PillSelectPanel } from '../../custom-ui/io/pill-select-panel.mjs'
import { useTooltipHandlers } from '../../custom-ui/overlays/tooltip.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { PanelActions } from '../workspace/panel-actions.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { useStore } from '../workspace/store.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { adjustCard, canAdjust } from '../../shared/monster-adjustment.mjs'
import {
  cardChanges,
  cardTarget,
  cardTitle,
  fetchCard,
  parseCardPath,
} from './card-api.mjs'
import { StatBlock } from './stat-block.mjs'

function viewClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 100%;
    & [data-adjust-name] {
      cursor: pointer;
      text-decoration: underline dotted;
      text-underline-offset: 3px;
      border-radius: ${theme.border.radius.small};
    }
    & [data-adjust-name]:hover,
    & [data-adjust-name]:focus-visible {
      background: ${theme.colors.background.hover};
      outline: none;
    }
  `
}

/** The adjustments the name offers. */
const ADJUSTMENT_OPTIONS = [
  { value: '', label: 'Normal' },
  { value: 'elite', label: 'Elite' },
  { value: 'weak', label: 'Weak' },
]

/**
 * Points the card's panel (a column or a floating panel) at the card with
 * `adjustment`, in place.
 */
function showAdjusted(state, column, name, adjustment) {
  const target = cardTarget(name, adjustment)
  const title = cardTitle(name, adjustment)
  if (state.replaceColumn?.(column.id, target, { title })) return
  state.replaceFloating?.(column.id, target, { title })
}

/**
 * Card actions a card's own view leaves out of its buttons: it already shows
 * the card.
 */
const SHOWN_HERE = new Set(['open-column'])

/**
 * @param {{ column: { id: string, target: { path: string } }, links?: object,
 *   state?: object }} props
 */
export function CardView({ column, links = linkActions, state = workspace }) {
  const theme = currentTheme.value
  const { name, adjustment } = parseCardPath(column.target.path)
  const [anchor, setAnchor] = useState(null)
  const nameTip = useTooltipHandlers('Click to make it elite or weak')
  const [card, setCard] = useState(null)
  const [error, setError] = useState(null)
  const changes = useStore(cardChanges)

  useEffect(() => {
    let live = true
    fetchCard(name)
      .then((found) => {
        if (!live) return
        setCard(found)
        setError(null)
      })
      .catch((err) => {
        if (!live) return
        setCard(null)
        setError(err.message)
      })
    return () => {
      live = false
    }
  }, [name, changes])

  const actions = links
    .getLinkActions(cardTarget(name, adjustment))
    .filter((action) => !SHOWN_HERE.has(action.id))

  const adjustable = canAdjust(card)
  const shown = adjustable ? adjustCard(card, adjustment) : card
  const openPicker = (e) => {
    if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    setAnchor(e.currentTarget.getBoundingClientRect())
  }
  const renderName = adjustable
    ? (text) =>
        html`<span
          role="button"
          tabindex="0"
          data-adjust-name=${adjustment || 'normal'}
          onClick=${openPicker}
          onKeyDown=${openPicker}
          ...${nameTip}
          >${text}</span
        >`
    : undefined

  return html`<div class=${viewClass(theme)} data-card-view=${name}>
    ${
      actions.length > 0 &&
      html`<${PanelActions} label="Homebrew actions">
        ${actions.map(
          (action) =>
            html`<${Button}
              key=${action.id}
              type="button"
              size="small"
              color="secondary"
              icon=${action.icon}
              onClick=${action.run}
              >${action.label}<//
            >`,
        )}
      <//>`
    }
    <${ErrorPanel} error=${error} />
    ${!card && !error && html`<${Caption}>Loading ${name}…<//>`}
    ${shown && html`<${StatBlock} card=${shown} renderName=${renderName} />`}
    <${PillSelectPanel}
      anchorRect=${anchor}
      options=${ADJUSTMENT_OPTIONS}
      value=${adjustment}
      size="small"
      color="secondary"
      onSelect=${(next) => showAdjusted(state, column, name, next)}
      onClose=${() => setAnchor(null)}
    />
  </div>`
}
