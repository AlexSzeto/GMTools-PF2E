/**
 * The Maps panel of the map editor: the campaign's battle maps, the open
 * one highlighted as the workspace highlights an open document, and the
 * tiles the open map uses against how many the GM owns.
 */
import { html } from 'htm/preact'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, H3, VerticalLayout } from '../../custom-ui/themed-base.mjs'
import { SaveStatusIcon } from '../documents/save-status.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'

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
      display: flex;
      align-items: center;
      gap: ${theme.spacing.tiny.gap};
      min-width: 0;
    }
    & .count {
      font-size: ${theme.typography.fontSize.small};
      white-space: nowrap;
    }
  `
}

function usageClass(theme) {
  return css`
    width: 100%;
    border-collapse: collapse;
    font-size: ${theme.typography.fontSize.small};
    & td {
      padding: ${theme.spacing.tiny.padding} ${theme.spacing.small.padding};
      vertical-align: top;
    }
    & td.count {
      white-space: nowrap;
      text-align: right;
      color: ${theme.colors.text.secondary};
    }
    & td.short {
      color: ${theme.colors.danger.background};
    }
  `
}

/** "used 4 of 6", and what is short or missing. */
export function usageNote(row) {
  if (row.missing) return { count: `used ${row.used}`, short: 'missing' }
  const short = row.used - row.owned
  return {
    count: `used ${row.used} of ${row.owned}`,
    short: short > 0 ? `short ${short}` : '',
  }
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
 *   usage?: object[],
 *   error?: string,
 * }} props - `maps` null while they load; `usage` is the open map's
 *   (`usage()` in map-model.mjs); `saveStatus` is the open map's, shown
 *   left of its name as a document column shows it left of its title.
 */
export function MapsPanel({
  maps,
  openId = null,
  onOpen,
  onRename,
  onDelete,
  onHistory,
  saveStatus = null,
  usage = [],
  error = '',
}) {
  const theme = currentTheme.value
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
          run: () => onDelete(map),
        },
      ],
    })
  }
  return html`
    <${VerticalLayout} gap="medium" data-maps-panel>
      <${ErrorPanel} error=${error} />
      ${maps === null && !error && html`<${Caption}>Loading maps…<//>`}
      ${
        maps?.length === 0 &&
        html`<${Caption} data-no-maps
          >No maps yet. New Map in the menu starts one.<//
        >`
      }
      ${
        maps?.length > 0 &&
        html`<ul class=${listClass(theme)} aria-label="Maps">
          ${maps.map(
            (map) =>
              html`<li key=${map.id}>
                <button
                  type="button"
                  data-map=${map.id}
                  aria-current=${map.id === openId ? 'true' : undefined}
                  onClick=${() => onOpen(map.id)}
                  onContextMenu=${(e) => menu(e, map)}
                >
                  <span class="title">
                    ${
                      map.id === openId &&
                      saveStatus &&
                      html`<${SaveStatusIcon}
                        status=${saveStatus.status}
                        message=${saveStatus.message}
                      />`
                    }
                    <span>${map.name}</span>
                  </span>
                  <span class="count">${map.tileCount} tiles</span>
                </button>
              </li>`,
          )}
        </ul>`
      }
      ${
        openId &&
        html`<${VerticalLayout} gap="small" data-placed-tiles>
          <${H3} style=${{ margin: 0 }}>Placed Tiles<//>
          ${
            usage.length === 0
              ? html`<${Caption} style=${{ margin: 0 }}
                  >No tiles on this map yet.<//
                >`
              : html`<table class=${usageClass(theme)}>
                  <tbody>
                    ${usage.map((row) => {
                      const note = usageNote(row)
                      return html`<tr key=${row.tile} data-usage=${row.tile}>
                        <td>${row.name}</td>
                        <td class="count">${note.count}</td>
                        <td class="count short">${note.short}</td>
                      </tr>`
                    })}
                  </tbody>
                </table>`
          }
        <//>`
      }
    <//>
  `
}
