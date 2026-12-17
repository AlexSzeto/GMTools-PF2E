// The card column view: one reference card as a stat block, reloaded when
// a card is saved or deleted anywhere, editing in place, with its actions.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { PanelActions } from '../workspace/panel-actions.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { useStore } from '../workspace/store.mjs'
import { cardChanges, cardTarget, fetchCard } from './card-api.mjs'
import { EditableCard, withCardMenu } from './editable-card.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'

function viewClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 100%;
  `
}

/**
 * Card actions a card's own view leaves out of its buttons: it already shows
 * the card.
 */
const SHOWN_HERE = new Set(['open-column', 'edit'])

/**
 * @param {{ column: { target: { path: string } }, links?: object }} props
 */
export function CardView({ column, links = linkActions }) {
  const theme = currentTheme.value
  const name = column.target.path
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
    .getLinkActions(cardTarget(name))
    .filter((action) => !SHOWN_HERE.has(action.id))

  return html`<div class=${viewClass(theme)} data-card-view=${name}>
    ${
      actions.length > 0 &&
      html`<${PanelActions} label="Card actions">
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
    ${
      card &&
      html`<div
        onContextMenu=${(event) => {
          event.preventDefault()
          showContextMenu({
            x: event.clientX,
            y: event.clientY,
            items: withCardMenu(event, actions),
          })
        }}
      >
        <${EditableCard} card=${card} links=${links} />
      </div>`
    }
  </div>`
}
