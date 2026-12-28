// The Cards panel: a grid of cards (homebrews and rules entries), left to
// right, then top to bottom, as many to a row as the panel is wide. A card in
// the grid is its column view in a fixed card-sized box with no header; its
// own actions menu carries Float and Close (`gridCardActions`).
import { html } from 'htm/preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import {
  defaultFloatingHeight,
  getColumnView,
  registerColumnView,
} from './column-views.mjs'
import { DROP_AREA_BORDER_WIDTH } from './drop-area.mjs'
import { linkActions } from './link-actions.mjs'
import { panelMenu } from './panel-menu.mjs'
import { panels } from './panel-registry.mjs'
import { useStore } from './store.mjs'
import {
  CARD_GRID_TARGET,
  CARD_GRID_TITLE,
  defaultColumnWidth,
  workspace,
} from './workspace-state.mjs'

/** How long a focused card's border stays highlighted, as a column's does. */
const FLASH_MS = 900

function gridClass(theme) {
  return css`
    display: flex;
    flex-wrap: wrap;
    align-content: flex-start;
    gap: ${theme.spacing.medium.gap};
  `
}

function cardClass(theme, flashing) {
  return css`
    flex: 0 0 auto;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    min-height: 0;
    background: ${theme.colors.background.card};
    border: ${DROP_AREA_BORDER_WIDTH} solid
      ${flashing ? theme.colors.border.highlight : theme.colors.border.secondary};
    border-radius: ${theme.border.radius.medium};
    transition: border-color 0.3s ease;
    & > .grid-card-body {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: ${theme.spacing.large.padding};
    }
  `
}

/**
 * The Float and Close items a card's actions menu ends with while the card
 * sits in the grid, where it has no header. Elsewhere, none.
 *
 * @param {{ id: string, grid?: boolean }} column
 * @param {object} state - Workspace state
 * @returns {object[]} Context menu items
 */
export function gridCardActions(column, state) {
  if (!column?.grid) return []
  return [
    {
      id: 'grid-float',
      label: 'Float',
      icon: 'window-mini',
      dividerBefore: true,
      run: () => state.floatGridCard(column.id),
    },
    {
      id: 'grid-close',
      label: 'Close',
      icon: 'x',
      run: () => state.closeGridCard(column.id),
    },
  ]
}

/** One card in the grid: its view in a card-sized box. */
function GridCard({ card, state, registry, links }) {
  const ref = useRef(null)
  const [flashing, setFlashing] = useState(false)
  const request = useStore(state.focusRequest)

  useEffect(() => {
    if (!request || request.id !== card.id) return
    ref.current?.scrollIntoView?.({
      behavior: 'smooth',
      block: 'nearest',
      inline: 'nearest',
    })
    setFlashing(true)
    const timer = setTimeout(() => setFlashing(false), FLASH_MS)
    return () => clearTimeout(timer)
  }, [request])

  const View = getColumnView(card.target.kind)
  const width = defaultColumnWidth(card.target.kind)
  const column = { ...card, width, grid: true }
  return html`<section
    ref=${ref}
    class=${cardClass(currentTheme.value, flashing)}
    style=${{
      width: `${width}px`,
      height: `${defaultFloatingHeight(card.target.kind)}px`,
    }}
    aria-label=${card.title}
    data-grid-card=${card.id}
    data-flash=${flashing}
    onContextMenu=${(event) =>
      panelMenu(event, () => state.closeGridCard(card.id))}
  >
    <div class="grid-card-body">
      <${View}
        column=${column}
        state=${state}
        registry=${registry}
        links=${links}
      />
    </div>
  </section>`
}

/**
 * The Cards panel's view: every card in the grid, in order.
 *
 * @param {{ state?: object, registry?: object, links?: object,
 *   onEmpty?: () => void }} props
 */
export function CardGrid({
  state = workspace,
  registry = panels,
  links = linkActions,
}) {
  const cards = useStore(state.gridCards)
  return html`<div class=${gridClass(currentTheme.value)} data-card-grid>
    ${cards.map(
      (card) =>
        html`<${GridCard}
          key=${card.id}
          card=${card}
          state=${state}
          registry=${registry}
          links=${links}
        />`,
    )}
  </div>`
}

/**
 * The Cards panel's width when it opens: two cards side by side (350 px
 * each), the gap between them, the panel's padding and its border.
 */
export const CARD_GRID_WIDTH = 2 * 350 + 8 + 2 * 16 + 2 * 2

/** What a click on the grid's empty end slot does (set by the rules feature). */
let emptyAction = null

/** Sets what a click on the grid's empty end slot does. */
export function setCardGridEmptyAction(action) {
  emptyAction = action
}

/**
 * Registers the Cards panel's column view for a workspace. Called by every
 * feature with cards, so it is there whichever of them a workspace has.
 *
 * @param {{ state?: object, registry?: object, links?: object }} [deps]
 */
export function registerCardGrid({
  state = workspace,
  registry = panels,
  links = linkActions,
} = {}) {
  registerColumnView(
    CARD_GRID_TARGET.kind,
    () =>
      html`<${CardGrid}
        state=${state}
        registry=${registry}
        links=${links}
        onEmpty=${() => emptyAction?.(state)}
      />`,
    { title: CARD_GRID_TITLE, width: CARD_GRID_WIDTH },
  )
}
