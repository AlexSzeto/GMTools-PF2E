/**
 * The map editor page (/map-editor). So far it holds the campaign's tile
 * library and Import Tiles; the editor itself comes with later stories.
 */
import { html } from 'htm/preact'
import { useCallback, useEffect, useMemo, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import {
  Caption,
  H1,
  H2,
  HorizontalEdgesLayout,
  VerticalLayout,
} from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { fetchCampaign } from '../workspace/campaign-api.mjs'
import { createStore } from '../workspace/store.mjs'
import { TopMenu } from '../workspace/top-menu.mjs'
import { ImportTilesModal } from './import-tiles-modal.mjs'
import { listTiles } from './tiles-api.mjs'

function tableClass(theme) {
  return css`
    border-collapse: collapse;
    font-size: ${theme.typography.fontSize.medium};
    & th {
      text-align: left;
      font-weight: normal;
      color: ${theme.colors.text.secondary};
      padding: 2px ${theme.spacing.small.gap};
    }
    & td {
      padding: 2px ${theme.spacing.small.gap};
    }
    & .swatch {
      display: inline-block;
      width: 1.2em;
      height: 1.2em;
      vertical-align: middle;
      border-radius: ${theme.border.radius.small};
      border: 1px solid ${theme.colors.border.primary};
    }
  `
}

/** The campaign's tiles as a table. */
export function TileTable({ tiles }) {
  const theme = currentTheme.value
  return html`
    <table class=${tableClass(theme)} data-tile-table>
      <thead>
        <tr>
          <th>Name</th>
          <th>Category</th>
          <th>Set</th>
          <th>Footprint</th>
          <th>Colour</th>
          <th>Owned</th>
        </tr>
      </thead>
      <tbody>
        ${tiles.map(
          (tile) => html`
            <tr key=${tile.id} data-tile=${tile.id}>
              <td>${tile.name}</td>
              <td>${tile.category}</td>
              <td>${tile.set}</td>
              <td>${tile.width} × ${tile.depth}</td>
              <td>
                <span
                  class="swatch"
                  style=${{ background: tile.colors[0] }}
                ></span>
              </td>
              <td>${tile.owned}</td>
            </tr>
          `,
        )}
      </tbody>
    </table>
  `
}

/** Go back to the workspace. */
function openWorkspace() {
  window.location.assign('/')
}

/**
 * The workspace's top bar for this page: the campaign's name and
 * description, and a Workspace entry. The Campaigns modal and the other
 * menu entries live in the workspace, so the name goes back there too.
 */
export function mapEditorMenuState(goHome = openWorkspace) {
  return {
    campaign: createStore(null),
    menuEntries: createStore([
      { id: 'workspace', label: 'Workspace', icon: 'home', onClick: goHome },
    ]),
  }
}

/**
 * @param {{ load?: () => Promise<object[]>, loadCampaign?: () => Promise<{ name: string, description?: string }>, goHome?: () => void }} props
 */
export function MapEditorPage({
  load = listTiles,
  loadCampaign = fetchCampaign,
  goHome = openWorkspace,
}) {
  const menu = useMemo(() => mapEditorMenuState(goHome), [goHome])
  const theme = currentTheme.value
  const [tiles, setTiles] = useState(null)
  const [error, setError] = useState('')
  const [importing, setImporting] = useState(false)

  const refresh = useCallback(() => {
    load()
      .then((list) => {
        setTiles(list)
        setError('')
      })
      .catch((e) => setError(`Could not load the tiles: ${e.message}`))
  }, [load])

  useEffect(() => {
    refresh()
    loadCampaign()
      .then((info) => {
        menu.campaign.value = info
      })
      .catch(() => {})
  }, [refresh, loadCampaign, menu])

  return html`
    <${TopMenu}
      state=${menu}
      onNameClick=${goHome}
      nameTooltip="back to the workspace"
    />
    <${VerticalLayout}
      gap="medium"
      data-map-editor
      style=${{ padding: theme.spacing.large.padding }}
    >
      <${H1} style=${{ margin: 0 }}>Map Editor<//>
      <${HorizontalEdgesLayout}>
        <${H2} style=${{ margin: 0 }}>Tiles<//>
        <${Button} icon="file-plus" onClick=${() => setImporting(true)}
          >Import Tiles<//
        >
      <//>
      <${ErrorPanel} error=${error} />
      ${
        tiles &&
        (tiles.length
          ? html`<${TileTable} tiles=${tiles} />`
          : html`<${Caption} style=${{ margin: 0 }} data-no-tiles
              >No tiles yet. Import Tiles reads OpenLOCK STL files into this
              campaign.<//
            >`)
      }
      <${ImportTilesModal}
        isOpen=${importing}
        existing=${tiles ?? []}
        onClose=${() => setImporting(false)}
        onSaved=${refresh}
      />
    <//>
  `
}
