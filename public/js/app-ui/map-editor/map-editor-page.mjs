/**
 * The map editor page (/map-editor): the workspace's top bar, the tile
 * library docked at the left in a resizable column, and the map area, which
 * the map editor story fills.
 */
import { html } from 'htm/preact'
import { useCallback, useEffect, useMemo, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { fetchCampaign } from '../workspace/campaign-api.mjs'
import { DockedColumn } from '../workspace/columns.mjs'
import { ContextMenuHost } from '../workspace/context-menu.mjs'
import { PanelMenuButton } from '../workspace/panel-actions.mjs'
import { createStore } from '../workspace/store.mjs'
import { TopMenu } from '../workspace/top-menu.mjs'
import { MIN_COLUMN_WIDTH } from '../workspace/workspace-state.mjs'
import { ImportTilesModal } from './import-tiles-modal.mjs'
import { EditableMap } from './map-editing.mjs'
import { TileLibraryPanel } from './tile-library.mjs'
import { listTiles } from './tiles-api.mjs'

/** Where the library column's width is kept between visits. */
export const LIBRARY_WIDTH_KEY = 'gmtools.mapEditor.libraryWidth'

/** The library column's width on a first visit. */
export const DEFAULT_LIBRARY_WIDTH = 360

/** The saved library width, or the default. */
export function savedLibraryWidth(storage = globalThis.localStorage) {
  const n = Number(storage?.getItem?.(LIBRARY_WIDTH_KEY))
  return Number.isFinite(n) && n >= MIN_COLUMN_WIDTH ? n : DEFAULT_LIBRARY_WIDTH
}

function shellClass() {
  return css`
    display: flex;
    flex-direction: column;
    height: 100vh;
    & > [data-map-editor] {
      flex: 1;
      min-height: 0;
      display: flex;
      align-items: stretch;
    }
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
 * @param {{ load?: () => Promise<object[]>, loadCampaign?: () => Promise<{ name: string, description?: string }>, goHome?: () => void, createView?: Function }} props
 *   `createView` makes the 3D map view (a stand-in in tests).
 */
export function MapEditorPage({
  load = listTiles,
  loadCampaign = fetchCampaign,
  goHome = openWorkspace,
  createView,
}) {
  const menu = useMemo(() => mapEditorMenuState(goHome), [goHome])
  const theme = currentTheme.value
  const [tiles, setTiles] = useState(null)
  const [error, setError] = useState('')
  // Which window of the tile table is open: 'import', 'manage' or null.
  const [tableMode, setTableMode] = useState(null)
  const [picked, setPicked] = useState(null)
  const [width, setWidth] = useState(() => savedLibraryWidth())
  const [map, setMap] = useState(() => ({ name: '', tiles: [] }))
  const [drawRotation, setDrawRotation] = useState(0)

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

  const resize = (next) => {
    setWidth(next)
    try {
      localStorage.setItem(LIBRARY_WIDTH_KEY, String(Math.round(next)))
    } catch {
      // Private browsing can refuse storage; the width still applies now.
    }
  }

  const menuItems = [
    {
      id: 'import',
      label: 'Import Tiles',
      icon: 'file-plus',
      run: () => setTableMode('import'),
    },
    {
      id: 'manage',
      label: 'Manage Tiles',
      icon: 'edit',
      run: () => setTableMode('manage'),
    },
  ]

  return html`
    <div class=${shellClass()}>
      <${TopMenu}
        state=${menu}
        onNameClick=${goHome}
        nameTooltip="back to the workspace"
      />
      <div
        data-map-editor
        style=${{
          padding: theme.spacing.medium.padding,
        }}
      >
        <${DockedColumn}
          title="Tiles"
          width=${width}
          onResize=${resize}
          data-library-column
          actions=${html`<${PanelMenuButton}
            label="tile library actions"
            items=${menuItems}
            color="transparent"
            data-library-menu
          />`}
        >
          <${TileLibraryPanel}
            tiles=${tiles}
            error=${error}
            picked=${picked}
            onPick=${(tile) => setPicked(tile.id)}
          />
        <//>
        <${EditableMap}
          map=${map}
          tiles=${tiles ?? []}
          onChange=${setMap}
          drawTile=${picked}
          drawRotation=${drawRotation}
          onDrawRotation=${setDrawRotation}
          createView=${createView}
        />
      </div>
      <${ImportTilesModal}
        isOpen=${tableMode !== null}
        manage=${tableMode === 'manage'}
        existing=${tiles ?? []}
        onClose=${() => setTableMode(null)}
        onSaved=${refresh}
        onDeleted=${(ids) => {
          if (ids.includes(picked)) setPicked(null)
          refresh()
        }}
      />
      <${ContextMenuHost} />
    </div>
  `
}
