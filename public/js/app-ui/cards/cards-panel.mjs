// The Cards panel: every reference card of the campaign with a filter. A
// click floats the card, a right-click lists its actions, and New card opens
// the editor.
import { html } from 'htm/preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { creatureType } from '../../shared/rules-format.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { ResultItem, ResultList } from '../result-list.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { PanelActions } from '../workspace/panel-actions.mjs'
import { useStore } from '../workspace/store.mjs'
import {
  cardChanges,
  cardTarget,
  fetchCards,
  filterCards,
} from './card-api.mjs'

function panelClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 100%;
  `
}

/** The second line of a card's result: its type and traits. */
export function cardDetail(card) {
  return [creatureType(card), (card.traits ?? []).join(', ')]
    .filter(Boolean)
    .join(' · ')
}

/**
 * @param {{ links?: object, onNew?: () => void }} props - `onNew` opens the
 *   editor for a new card
 */
export function CardsPanel({ links = linkActions, onNew }) {
  const theme = currentTheme.value
  const [cards, setCards] = useState(null)
  const [error, setError] = useState(null)
  const [text, setText] = useState('')
  const changes = useStore(cardChanges)

  useEffect(() => {
    fetchCards()
      .then((list) => {
        setCards(list)
        setError(null)
      })
      .catch((err) => setError(err.message))
  }, [changes])

  const shown = useMemo(() => filterCards(cards ?? [], text), [cards, text])

  const menu = (event, card) => {
    event.preventDefault()
    event.stopPropagation()
    showContextMenu({
      x: event.clientX,
      y: event.clientY,
      items: links.getLinkActions(cardTarget(card.name)),
    })
  }

  return html`<div class=${panelClass(theme)} data-cards-panel>
    ${
      onNew &&
      html`<${PanelActions} label="Homebrew actions">
        <${Button}
          type="button"
          size="small"
          color="secondary"
          icon="plus"
          onClick=${onNew}
          >New homebrew<//
        >
      <//>`
    }
    <${Input}
      label="Filter homebrews"
      id="cards-panel-filter"
      widthScale="full"
      size="small"
      placeholder="name, type or trait"
      value=${text}
      onInput=${(e) => setText(e.target.value)}
    />
    <${ErrorPanel} error=${error} />
    ${cards === null && !error && html`<${Caption}>Loading homebrews…<//>`}
    ${
      cards?.length === 0 &&
      html`<${Caption}
        >This campaign has no homebrews yet. Make one with New homebrew.<//
      >`
    }
    ${
      cards?.length > 0 &&
      shown.length === 0 &&
      html`<${Caption}>No homebrew matches.<//>`
    }
    ${
      shown.length > 0 &&
      html`<${ResultList} label="Cards" rows=${8}>
        ${shown.map(
          (card) =>
            html`<${ResultItem}
              key=${card.name}
              detail=${cardDetail(card)}
              tooltip=${`${card.name}\nRight-click for more`}
              data-card=${card.name}
              onClick=${() =>
                links.viewTarget(cardTarget(card.name), { title: card.name })}
              onContextMenu=${(event) => menu(event, card)}
              >${card.name}<//
            >`,
        )}
      <//>`
    }
  </div>`
}
