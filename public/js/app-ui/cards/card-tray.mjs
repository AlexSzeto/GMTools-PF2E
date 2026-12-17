// The Cards panel: a reading tray. Clicking a card or rules link, or picking
// one in Find, puts it at the top; each shows in full, as a grid or as a
// stack where the top line of each shows and hovering lifts the whole card
// above the others. Cards drag out into documents, the Initiative panel and
// the Party panel, and a right-click lists their actions.
import { html } from 'htm/preact'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { FavoriteButton } from '../workspace/favorite-button.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { PanelActions, PanelMenuButton } from '../workspace/panel-actions.mjs'
import { useStore } from '../workspace/store.mjs'
import {
  clearTray,
  removeFromTray,
  setTrayLayout,
  trayKey,
  trayStore,
} from '../workspace/tray-store.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import {
  ReferenceBlock,
  referenceTarget,
  referenceTitle,
} from './reference-block.mjs'
import { endReferenceDrag, startReferenceDrag } from './reference-drag.mjs'
import { withCardMenu } from './editable-card.mjs'

/** The narrowest a card in the grid gets. */
export const TRAY_CARD_WIDTH = '320px'

/** How much of each card a stack shows: its heading line. */
export const STACK_PEEK = '2.6em'

function trayClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 100%;
    & .items {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    & .items[data-layout='grid'] {
      display: grid;
      grid-template-columns: repeat(
        auto-fill,
        minmax(min(${TRAY_CARD_WIDTH}, 100%), 1fr)
      );
      gap: ${theme.spacing.medium.gap};
      align-items: start;
    }
    & .items[data-layout='stack'] {
      display: flex;
      flex-direction: column;
    }
    & .item {
      position: relative;
    }
    & .card {
      padding: ${theme.spacing.medium.padding};
      border: ${theme.border.width} ${theme.border.style}
        ${theme.colors.border.secondary};
      border-radius: ${theme.border.radius.medium};
      background: ${theme.colors.background.secondary};
      cursor: grab;
    }
    /* In a stack each card keeps its heading line in view; the rest of it
       floats over the cards below while the pointer is on it. The last card
       has nothing under it, so it shows in full. */
    & .items[data-layout='stack'] .item {
      height: calc(${STACK_PEEK} + 2 * ${theme.spacing.medium.padding});
    }
    & .items[data-layout='stack'] .item:last-child {
      height: auto;
    }
    & .items[data-layout='stack'] .item:not(:last-child) .card {
      position: absolute;
      inset: 0 0 auto 0;
      max-height: calc(${STACK_PEEK} + 2 * ${theme.spacing.medium.padding});
      overflow: hidden;
    }
    & .items[data-layout='stack'] .item:not(:last-child):hover,
    & .items[data-layout='stack'] .item:not(:last-child):focus-within {
      z-index: 2;
    }
    & .items[data-layout='stack'] .item:not(:last-child):hover .card,
    & .items[data-layout='stack'] .item:not(:last-child):focus-within .card {
      max-height: none;
      overflow: visible;
      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35);
    }
    & .item-buttons {
      position: absolute;
      top: ${theme.spacing.small.padding};
      right: ${theme.spacing.small.padding};
      z-index: 1;
      display: flex;
      gap: ${theme.spacing.tiny.gap};
      opacity: 0;
      transition: opacity 0.12s;
    }
    & .item:hover .item-buttons,
    & .item:focus-within .item-buttons {
      opacity: 1;
    }
  `
}

/**
 * The tray's right-click menu for one item: its link actions, then Remove
 * from the panel.
 */
export function trayItemMenu(item, links = linkActions, tray = trayStore) {
  return [
    ...links.getLinkActions(referenceTarget(item)),
    {
      id: 'remove-from-tray',
      label: 'Remove from the panel',
      icon: 'x',
      dividerBefore: true,
      run: () => removeFromTray(item, tray),
    },
  ]
}

/** One item of the tray, with a heart and a remove button on hover. */
function TrayItem({ item, state, links, tray, renderCard }) {
  const title = referenceTitle(item)
  const key = trayKey(item)
  const menu = (event) => {
    if (event.defaultPrevented) return
    event.preventDefault()
    showContextMenu({
      x: event.clientX,
      y: event.clientY,
      items: withCardMenu(event, trayItemMenu(item, links, tray)),
    })
  }
  return html`<li class="item" data-tray-item=${key}>
    <div
      class="card"
      draggable="true"
      title="Drag into a document or the Initiative panel; right-click for more"
      ondragstart=${(event) =>
        startReferenceDrag(event, { ...item, name: title })}
      ondragend=${endReferenceDrag}
      onContextMenu=${menu}
    >
      <${ReferenceBlock} item=${item} links=${links} renderCard=${renderCard} />
    </div>
    <div class="item-buttons">
      <${FavoriteButton} state=${state} path=${key} name=${title} />
      <${Button}
        type="button"
        size="tiny"
        color="secondary"
        icon="x"
        aria-label=${`Remove ${title} from the panel`}
        title="Remove from the panel"
        data-tray-remove
        onClick=${(event) => {
          event.stopPropagation()
          removeFromTray(item, tray)
        }}
      />
    </div>
  </li>`
}

/**
 * @param {{ state?: object, links?: object, tray?: object,
 *   onFind?: () => void, onNew?: () => void,
 *   renderCard?: (card: object) => any }} props - `onFind` opens the search
 *   for cards and rules, `onNew` makes a new card, `renderCard` draws a card
 *   (the editable card)
 */
export function CardTray({
  state = workspace,
  links = linkActions,
  tray = trayStore,
  onFind,
  onNew,
  renderCard,
}) {
  const theme = currentTheme.value
  const { items, layout } = useStore(tray)
  const layoutButton = (value, icon, label) =>
    html`<${Button}
      type="button"
      size="small"
      color=${layout === value ? 'primary' : 'secondary'}
      icon=${icon}
      aria-pressed=${layout === value}
      aria-label=${label}
      title=${label}
      data-tray-layout=${value}
      onClick=${() => setTrayLayout(value, tray)}
    />`
  return html`<div class=${trayClass(theme)} data-cards-panel>
    <${PanelActions} label="Cards panel actions">
      ${
        onFind &&
        html`<${Button}
          type="button"
          size="small"
          color="secondary"
          icon="search"
          data-tray-find
          onClick=${onFind}
          >Find<//
        >`
      }
      ${
        onNew &&
        html`<${Button}
          type="button"
          size="small"
          color="secondary"
          icon="plus"
          data-tray-new
          onClick=${onNew}
          >New card<//
        >`
      }
      ${layoutButton('grid', 'grid', 'Show as a grid')}
      ${layoutButton('stack', 'layers', 'Show as a stack')}
      <${PanelMenuButton}
        label="More card actions"
        items=${[
          {
            id: 'clear-tray',
            label: 'Clear the panel',
            icon: 'x',
            run: () => clearTray(tray),
          },
        ]}
      />
    <//>
    ${
      items.length === 0 &&
      html`<${Caption}
        >Click a card or rules link, or use Find, and it shows here.<//
      >`
    }
    ${
      items.length > 0 &&
      html`<ul class="items" data-layout=${layout} aria-label="Cards to read">
        ${items.map(
          (item) =>
            html`<${TrayItem}
              key=${trayKey(item)}
              item=${item}
              state=${state}
              links=${links}
              tray=${tray}
              renderCard=${renderCard}
            />`,
        )}
      </ul>`
    }
  </div>`
}
