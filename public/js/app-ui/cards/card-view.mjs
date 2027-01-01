// The card column view: one reference card as a stat block, reloaded when
// a card is saved or deleted anywhere, with its card actions. A creature's
// name picks an Elite or Weak adjustment, carried in the panel's target.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { HeaderActions, PanelMenuButton } from '../workspace/panel-actions.mjs'
import { GridCloseButton } from '../workspace/card-grid.mjs'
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
import { PickText } from '../rules/pick-text.mjs'

function viewClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 100%;
  `
}

/** The adjustments a creature's name offers. */
export const ADJUSTMENT_OPTIONS = [
  { value: '', label: 'Normal' },
  { value: 'elite', label: 'Elite' },
  { value: 'weak', label: 'Weak' },
]

/** A creature's name that picks Normal, Elite or Weak (`data-adjust-name`). */
export const adjustableName = (adjustment, onSelect) => (text) =>
  html`<${PickText}
    value=${adjustment}
    options=${ADJUSTMENT_OPTIONS}
    onSelect=${onSelect}
    tooltip="click to make it elite or weak"
    data-adjust-name=${adjustment || 'normal'}
    >${text}<//
  >`

/**
 * Points the card's panel (a column or a floating panel) at the card with
 * `adjustment`, in place.
 */
function showAdjusted(state, column, name, adjustment) {
  const target = cardTarget(name, adjustment)
  const title = cardTitle(name, adjustment)
  if (state.replaceGridCard?.(column.id, target, { title })) return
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
  const renderName = adjustable
    ? adjustableName(adjustment, (next) =>
        showAdjusted(state, column, name, next),
      )
    : undefined

  return html`<div class=${viewClass(theme)} data-card-view=${name}>
    ${
      (actions.length > 0 || column.grid) &&
      html`<${HeaderActions} label="Homebrew actions">
        ${
          column.grid
            ? html`<${GridCloseButton} column=${column} state=${state} />`
            : html`<${PanelMenuButton}
                label="homebrew actions"
                items=${() =>
                  links
                    .getLinkActions(cardTarget(name, adjustment))
                    .filter((action) => !SHOWN_HERE.has(action.id))}
                data-actions-menu
              />`
        }
      <//>`
    }
    <${ErrorPanel} error=${error} />
    ${!card && !error && html`<${Caption}>Loading ${name}…<//>`}
    ${shown && html`<${StatBlock} card=${shown} renderName=${renderName} />`}
  </div>`
}
