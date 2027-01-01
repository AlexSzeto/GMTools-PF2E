/**
 * The maps sidebar of the map editor, built like the workspace's documents
 * list: the campaign's battle maps under a filter, the open one highlighted
 * as an open document is, and the open map's save icon left of the "Maps"
 * title as a document column shows it left of its title.
 */
import { html } from 'htm/preact'
import { useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { scrollingList } from '../scroll-list.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { SaveStatusIcon } from '../documents/save-status.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { SearchInput } from '../search-input.mjs'

function listClass(theme) {
  return css`
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
    & button {
      display: flex;
      justify-content: space-between;
      gap: ${theme.spacing.small.gap};
      width: 100%;
      border: none;
      cursor: pointer;
      font-family: inherit;
      font-size: ${theme.typography.fontSize.medium};
      text-align: left;
      padding: ${theme.spacing.small.padding} ${theme.spacing.medium.padding};
      border-radius: ${theme.border.radius.small};
      color: ${theme.colors.text.secondary};
      background: transparent;
    }
    & button[aria-current='true'] {
      color: ${theme.colors.text.primary};
      background: ${theme.colors.background.tertiary};
    }
    & button:hover,
    & button:focus-visible {
      color: ${theme.colors.text.primary};
      background: ${theme.colors.background.hover};
      outline: none;
    }
    & .title {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    & .count {
      font-size: ${theme.typography.fontSize.small};
      white-space: nowrap;
    }
  `
}

// 260px wide like the documents list, or as narrow as its collapse button.
function sideClass(theme) {
  return css`
    box-sizing: border-box;
    flex: none;
    width: 260px;
    &[data-collapsed] {
      width: auto;
    }
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    padding: ${theme.spacing.medium.padding};
    background: ${theme.colors.background.secondary};
    border-right: 1px solid ${theme.colors.border.secondary};
    min-height: 0;
    & > .head,
    & > .filter {
      flex: none;
      display: flex;
      align-items: center;
      gap: ${theme.spacing.small.gap};
    }
    & > .head h2 {
      flex: 1;
      min-width: 0;
      margin: 0;
      font-size: ${theme.typography.fontSize.medium};
    }
    & > .filter > :first-child {
      flex: 1;
      min-width: 0;
    }
    & > .scroll {
      flex: 1;
      min-height: 0;
      ${scrollingList(theme)}
    }
  `
}

/** Where the sidebar's collapsed choice is kept, per browser. */
export const MAPS_COLLAPSED_KEY = 'gmtools.mapEditor.mapsCollapsed'

function readCollapsed() {
  try {
    return globalThis.localStorage?.getItem(MAPS_COLLAPSED_KEY) === 'true'
  } catch {
    return false
  }
}

function keepCollapsed(collapsed) {
  try {
    globalThis.localStorage?.setItem(
      MAPS_COLLAPSED_KEY,
      collapsed ? 'true' : 'false',
    )
  } catch {
    // A full or blocked storage only loses the choice.
  }
}

/** The maps whose name or id holds every word of `text`, any case. */
export function filterMaps(maps, text) {
  const words = String(text ?? '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
  if (words.length === 0) return maps
  return maps.filter((map) => {
    const hay = `${map.name ?? ''} ${map.id ?? ''}`.toLowerCase()
    return words.every((word) => hay.includes(word))
  })
}

/**
 * @param {{
 *   maps: object[]|null,
 *   openId?: string|null,
 *   onOpen: (id: string) => void,
 *   onRename: (map: object) => void,
 *   onDelete: (map: object) => void,
 *   onHistory?: (map: object) => void,
 *   saveStatus?: { status: string, message?: string },
 *   actions?: preact.ComponentChildren,
 *   error?: string,
 * }} props - `maps` null while they load; `saveStatus` is the open map's,
 *   shown left of the "Maps" title; `actions` is the maps menu, at the
 *   right of the title.
 */
export function MapsSidebar({
  maps,
  openId = null,
  onOpen,
  onRename,
  onDelete,
  onHistory,
  saveStatus = null,
  actions = null,
  error = '',
}) {
  const theme = currentTheme.value
  const [filter, setFilter] = useState('')
  const [folded, setFolded] = useState(readCollapsed)
  const fold = () => {
    setFolded(!folded)
    keepCollapsed(!folded)
  }
  const shown = maps ? filterMaps(maps, filter) : null
  const menu = (event, map) => {
    event.preventDefault()
    showContextMenu({
      x: event.clientX,
      y: event.clientY,
      items: [
        {
          id: 'rename',
          label: 'Rename',
          icon: 'edit',
          run: () => onRename(map),
        },
        ...(onHistory
          ? [
              {
                id: 'history',
                label: 'History…',
                icon: 'time',
                run: () => onHistory(map),
              },
            ]
          : []),
        {
          id: 'delete',
          label: 'Delete',
          icon: 'trash',
          dividerBefore: true,
          run: () => onDelete(map),
        },
      ],
    })
  }
  const collapse = html`<${Button}
    type="button"
    size="small"
    color="secondary"
    icon=${folded ? 'chevrons-right' : 'chevrons-left'}
    aria-label=${folded ? 'expand the maps list' : 'collapse the maps list'}
    aria-expanded=${!folded}
    tooltip=${folded ? 'expand the maps list' : 'collapse the maps list'}
    data-collapse-maps
    onClick=${fold}
  />`
  if (folded) {
    return html`<aside
      class=${sideClass(theme)}
      data-collapsed=""
      data-maps-sidebar
    >
      <div class="filter">${collapse}</div>
    </aside>`
  }
  return html`
    <aside class=${sideClass(theme)} data-maps-sidebar>
      <div class="head" data-maps-head>
        ${
          openId &&
          saveStatus &&
          html`<${SaveStatusIcon}
            status=${saveStatus.status}
            message=${saveStatus.message}
          />`
        }
        <h2>Maps</h2>
        ${actions}
      </div>
      <div class="filter">
        <div>
          <${SearchInput}
            size="small"
            widthScale="full"
            prefix="search"
            placeholder="filter maps"
            aria-label="Filter maps"
            value=${filter}
            onInput=${(e) => setFilter(e.target.value)}
            onClear=${() => setFilter('')}
            data-maps-filter
          />
        </div>
        ${collapse}
      </div>
      <${ErrorPanel} error=${error} />
      <div class="scroll">
        ${maps === null && !error && html`<${Caption}>Loading maps…<//>`}
        ${
          maps?.length === 0 &&
          html`<${Caption} data-no-maps
            >No maps yet. New Map in the menu starts one.<//
          >`
        }
        ${
          maps?.length > 0 &&
          shown.length === 0 &&
          html`<${Caption} data-no-match>No maps match the filter.<//>`
        }
        ${
          shown?.length > 0 &&
          html`<ul class=${listClass(theme)} aria-label="Maps">
            ${shown.map(
              (map) =>
                html`<li key=${map.id}>
                  <button
                    type="button"
                    data-map=${map.id}
                    aria-current=${map.id === openId ? 'true' : undefined}
                    onClick=${() => onOpen(map.id)}
                    onContextMenu=${(e) => menu(e, map)}
                  >
                    <span class="title">${map.name}</span>
                    <span class="count">${map.tileCount} tiles</span>
                  </button>
                </li>`,
            )}
          </ul>`
        }
      </div>
    </aside>
  `
}
