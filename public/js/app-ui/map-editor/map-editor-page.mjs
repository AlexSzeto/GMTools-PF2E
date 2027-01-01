/**
 * The map editor page (/map-editor): the workspace's top bar, the maps
 * sidebar at the left (built like the documents list), the open map, and
 * the tile library docked at the right in a resizable column. Tiles Inventory
 * floats, opened from the top bar.
 */
import { html } from 'htm/preact'
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { fetchCampaign } from '../workspace/campaign-api.mjs'
import { DockedColumn } from '../workspace/columns.mjs'
import { ContextMenuHost } from '../workspace/context-menu.mjs'
import { PanelMenuButton } from '../workspace/panel-actions.mjs'
import { createStore } from '../workspace/store.mjs'
import { TopMenu } from '../workspace/top-menu.mjs'
import { registerSystemPanels } from '../workspace/builtins.mjs'
import { ModalPanelHost } from '../workspace/modal-panel-host.mjs'
import { createPanelRegistry } from '../workspace/panel-registry.mjs'
import { runMenuShortcut } from '../workspace/shortcuts.mjs'
import { log } from '../../custom-ui/logger.mjs'
import { MIN_COLUMN_WIDTH } from '../workspace/workspace-state.mjs'
import { ImportTilesModal, isStlFile } from './import-tiles-modal.mjs'
import { MapConflictModal } from './map-conflict-modal.mjs'
import { LabelsPanel } from './labels-panel.mjs'
import { EditableMap } from './map-editing.mjs'
import { MapHistoryModal } from './map-history-modal.mjs'
import { labelsOf, usage } from './map-model.mjs'
import { MapsSidebar } from './maps-panel.mjs'
import { LAYERS, MAP_EDITOR_MENU } from './map-editor-menu.mjs'
import { PlacedTilesPanel } from './placed-tiles-panel.mjs'
import { keepVisibility, savedVisibility } from './visibility.mjs'
import { DEFAULT_MAPS_API, useBattleMaps } from './use-battle-maps.mjs'
import { listProps } from './props-api.mjs'
import { TileLibraryPanel } from './tile-library.mjs'
import { listTiles } from './tiles-api.mjs'

/** Where the library column's width is kept between visits. */
export const LIBRARY_WIDTH_KEY = 'gmtools.mapEditor.libraryWidth'

/** The library column's width on a first visit. */
export const DEFAULT_LIBRARY_WIDTH = 360

export { LAYERS, MAP_EDITOR_MENU }

/** Where the open layer is kept between visits. */
export const LAYER_KEY = 'gmtools.mapEditor.layer'

/** The saved layer, or Tiles. */
export function savedLayer(storage = globalThis.localStorage) {
  let id = null
  try {
    id = storage?.getItem?.(LAYER_KEY)
  } catch {
    // No storage: the Tiles layer.
  }
  return LAYERS.some((layer) => layer.id === id) ? id : 'tiles'
}

/**
 * The status bar's tile info: the selection, else the drawing tile and its
 * rotation, else that no tile is selected.
 *
 * @param {{ selected: number, drawing: object|null, rotation: number }} state
 */
export function tileInfo({ selected, drawing, rotation }) {
  if (selected > 0) {
    return `${selected} ${selected === 1 ? 'tile' : 'tiles'} selected for editing`
  }
  if (drawing) return `drawing ${drawing.name} @ ${rotation}°`
  return 'no tile selected'
}

/**
 * The status bar's info in the Props layer: the selection, else the
 * drawing prop and its rotation, else that no prop is selected.
 *
 * @param {{ selected: number, drawing: object|null, rotation: number }} state
 */
export function propInfo({ selected, drawing, rotation }) {
  if (selected > 0) {
    return `${selected} ${selected === 1 ? 'prop' : 'props'} selected for editing`
  }
  if (drawing) return `drawing ${drawing.name} @ ${rotation}°`
  return 'no prop selected'
}

/** The status bar's info in the Labels layer: how many labels. */
export function labelInfo(count) {
  return `${count} ${count === 1 ? 'label' : 'labels'} on this map`
}

/** A saved column width, or `fallback`. */
export function savedWidth(key, fallback, storage = globalThis.localStorage) {
  let n = NaN
  try {
    n = Number(storage?.getItem?.(key))
  } catch {
    // No storage: the default width.
  }
  return Number.isFinite(n) && n >= MIN_COLUMN_WIDTH ? n : fallback
}

/** The saved library width, or the default. */
export function savedLibraryWidth(storage = globalThis.localStorage) {
  return savedWidth(LIBRARY_WIDTH_KEY, DEFAULT_LIBRARY_WIDTH, storage)
}

/** Keep a column width for the next visit. */
function keepWidth(key, width) {
  try {
    localStorage.setItem(key, String(Math.round(width)))
  } catch {
    // Private browsing can refuse storage; the width still applies now.
  }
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
    & > [data-map-editor] > [data-map-area] {
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: stretch;
    }
  `
}

// The status line along the bottom of the page.
function statusBarClass(theme) {
  return css`
    flex: none;
    min-height: 1.6em;
    display: flex;
    align-items: center;
    padding: ${theme.spacing.tiny.padding} ${theme.spacing.medium.padding};
    border-top: 1px solid ${theme.colors.border.secondary};
    background: ${theme.colors.background.panel ?? theme.colors.background.secondary};
    justify-content: space-between;
    gap: ${theme.spacing.medium.gap};
    & > * {
      margin: 0;
    }
  `
}

function emptyMapClass() {
  return css`
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
  `
}

/** Go back to the workspace. */
function openWorkspace() {
  window.location.assign('/')
}

/**
 * The workspace's top bar for this page: the campaign's name and
 * description, a Workspace entry, Tiles Inventory, which opens or closes
 * that panel, Export Image, and the Layers menu. Shortcuts and the System menu are
 * added by the page's panel registry. The Campaigns modal and the other menu
 * entries live in the workspace, so the name goes back there too.
 */
export function mapEditorMenuState(
  goHome = openWorkspace,
  togglePlacedTiles = () => {},
  pickLayer = () => {},
  layer = 'tiles',
  exportImage = () => {},
) {
  const menuEntries = createStore(
    layerEntries(goHome, togglePlacedTiles, pickLayer, layer, exportImage),
  )
  return {
    campaign: createStore(null),
    menuEntries,
    // What a panel registry needs of a page's state: Shortcuts, Settings
    // and Statistics add their entries, and a missing panel is reported.
    registerMenuEntry(entry) {
      menuEntries.value = [
        ...menuEntries.value.filter((e) => e.id !== entry.id),
        entry,
      ]
    },
    notify(message) {
      log('map-editor', 'warn', message)
    },
  }
}

/** The top bar's entries; the open layer's entry is ticked. */
function layerEntries(
  goHome,
  togglePlacedTiles,
  pickLayer,
  layer,
  exportImage,
) {
  return [
    { id: 'workspace', label: 'Workspace', icon: 'home', onClick: goHome },
    {
      id: 'placed-tiles',
      label: 'Tiles Inventory',
      icon: 'list-ul',
      onClick: togglePlacedTiles,
    },
    {
      id: 'export-image',
      label: 'Export Image',
      icon: 'image',
      onClick: exportImage,
    },
    ...LAYERS.map((entry) => ({
      id: `layer:${entry.id}`,
      label: entry.label,
      icon: entry.id === layer ? 'check' : entry.icon,
      onClick: () => pickLayer(entry.id),
    })),
  ]
}

/**
 * @param {{ load?: () => Promise<object[]>, loadProps?: () => Promise<object[]>, loadCampaign?: () => Promise<{ name: string, description?: string }>, goHome?: () => void, createView?: Function }} props
 *   `load` and `loadProps` list the tile and props libraries.
 *   `createView` makes the 3D map view and `mapsApi` stands in for the
 *   server and dialogs (`DEFAULT_MAPS_API` in use-battle-maps.mjs) in tests.
 */
export function MapEditorPage({
  load = listTiles,
  loadProps = listProps,
  loadCampaign = fetchCampaign,
  goHome = openWorkspace,
  createView,
  mapsApi,
}) {
  const [placedOpen, setPlacedOpen] = useState(false)
  const [layer, setLayer] = useState(() => savedLayer())
  const pickLayer = (next) => {
    setLayer(next)
    try {
      localStorage.setItem(LAYER_KEY, next)
    } catch {
      // Private browsing can refuse storage; the layer still opens now.
    }
  }
  // The top bar's Export Image runs whatever exporting means now (the
  // open map, the view, what shows); the menu itself is made once.
  const exportNow = useRef(() => {})
  const menu = useMemo(
    () =>
      mapEditorMenuState(
        goHome,
        () => setPlacedOpen((open) => !open),
        pickLayer,
        layer,
        () => exportNow.current(),
      ),
    [goHome],
  )
  // Shortcuts and System's Settings and Statistics: the workspace's own
  // modals, in a panel registry of this page's.
  const registry = useMemo(() => {
    const made = createPanelRegistry({ state: menu })
    registerSystemPanels({
      registry: made,
      state: menu,
      page: 'map-editor',
      layout: MAP_EDITOR_MENU,
    })
    return made
  }, [menu])
  // The combinations set in Settings (loaded by the page's entry module,
  // map-editor.mjs) open this page's menu entries.
  useEffect(() => {
    const onKeyDown = (event) => runMenuShortcut(event, menu)
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [menu])
  // The open layer's entry is ticked in the Layers menu.
  useEffect(() => {
    menu.menuEntries.value = menu.menuEntries.value.map((entry) => {
      const found = LAYERS.find((l) => `layer:${l.id}` === entry.id)
      return found
        ? { ...entry, icon: found.id === layer ? 'check' : found.icon }
        : entry
    })
  }, [layer, menu])
  const theme = currentTheme.value
  const [tiles, setTiles] = useState(null)
  const [error, setError] = useState('')
  // Which window of the tile table is open: 'import', 'manage' or null.
  const [tableMode, setTableMode] = useState(null)
  // The one tile Manage Tile lists (its id), or null for the whole library.
  const [tableOnly, setTableOnly] = useState(null)
  const [picked, setPicked] = useState(null)
  // The props library, as the tiles: the list, the drawing prop, its
  // rotation in degrees, and which window of the props table is open.
  const [props, setProps] = useState(null)
  const [propsError, setPropsError] = useState('')
  const [propTableMode, setPropTableMode] = useState(null)
  const [propTableOnly, setPropTableOnly] = useState(null)
  // STL files dropped on the Tiles or Props panel, for its Import modal.
  const [droppedTiles, setDroppedTiles] = useState(null)
  const [droppedProps, setDroppedProps] = useState(null)
  /** A drop with an STL in it opens Import with the files; others do nothing. */
  const dropInto = (setFiles, setMode) => (files) => {
    if (!files.some(isStlFile)) return
    setFiles(files)
    setMode('import')
  }
  const [pickedProp, setPickedProp] = useState(null)
  const [propRotation, setPropRotation] = useState(0)
  const [width, setWidth] = useState(() => savedLibraryWidth())
  const [drawRotation, setDrawRotation] = useState(0)
  // How many tiles are selected on the open map (for the status bar).
  const [selectedCount, setSelectedCount] = useState(0)
  // The 45° preview stays on when another map is opened.
  const [tilted, setTilted] = useState(false)
  // Height shading top down (temporary H toggle, for comparing): on at
  // every visit, not saved.
  const [heightShade, setHeightShade] = useState(true)
  // Counts picks from the Tiles and Props lists; each clears the map's
  // selection.
  const [deselect, setDeselect] = useState(0)
  const deselectMap = () => setDeselect((n) => n + 1)
  // Which content shows (edges, props, labels), in both views and in
  // exported pictures; kept between visits.
  const [visibility, setVisibility] = useState(() => savedVisibility())
  const changeVisibility = (next) => {
    setVisibility(next)
    keepVisibility(next)
  }
  // The map whose History modal is open: `{ id, name }` or null.
  const [historyOf, setHistoryOf] = useState(null)
  // The open map's 3D view, for exporting what it shows.
  const mapView = useRef(null)
  const maps = useBattleMaps(mapsApi ? { api: mapsApi } : undefined)
  const placed = useMemo(
    () => (maps.map ? usage(maps.map, tiles ?? []) : []),
    [maps.map, tiles],
  )

  const refresh = useCallback(() => {
    load()
      .then((list) => {
        setTiles(list)
        setError('')
      })
      .catch((e) => setError(`Could not load the tiles: ${e.message}`))
  }, [load])

  const refreshProps = useCallback(() => {
    loadProps()
      .then((list) => {
        setProps(list)
        setPropsError('')
      })
      .catch((e) => setPropsError(`Could not load the props: ${e.message}`))
  }, [loadProps])

  useEffect(() => {
    refreshProps()
  }, [refreshProps])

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
    keepWidth(LIBRARY_WIDTH_KEY, next)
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
      run: () => {
        setTableOnly(null)
        setTableMode('manage')
      },
    },
  ]

  const propItems = [
    {
      id: 'import',
      label: 'Import Props',
      icon: 'file-plus',
      run: () => setPropTableMode('import'),
    },
    {
      id: 'manage',
      label: 'Manage Props',
      icon: 'edit',
      run: () => {
        setPropTableOnly(null)
        setPropTableMode('manage')
      },
    },
  ]

  // Top down, the whole map as a "Map" picture; in the 45° view, a new
  // "View" screenshot of what the view shows. Either draws only what shows.
  exportNow.current = () =>
    tilted
      ? maps.exportView(mapView.current, { visibility, props: props ?? [] })
      : maps.exportImage(tiles ?? [], {
          edges: visibility.edges,
          props: props ?? [],
          visibility,
          heightShade,
        })

  const mapItems = [
    {
      id: 'new-map',
      label: 'New Map',
      icon: 'file-plus',
      run: maps.create,
    },
    ...(maps.map
      ? [
          {
            id: 'history',
            label: 'History…',
            icon: 'time',
            run: () => setHistoryOf({ id: maps.openId, name: maps.map.name }),
          },
        ]
      : []),
  ]

  return html`
    <div class=${shellClass()}>
      <${TopMenu}
        state=${menu}
        layout=${MAP_EDITOR_MENU}
        onNameClick=${goHome}
        nameTooltip="back to the workspace"
      />
      <div data-map-editor>
        <${MapsSidebar}
          maps=${maps.maps}
          openId=${maps.openId}
          onOpen=${maps.open}
          onRename=${maps.rename}
          onDelete=${maps.remove}
          saveStatus=${maps.saveStatus}
          onHistory=${(entry) =>
            setHistoryOf({ id: entry.id, name: entry.name })}
          error=${maps.error}
          actions=${html`<${PanelMenuButton}
            label="map actions"
            items=${mapItems}
            color="transparent"
            data-maps-menu
          />`}
        />
        <div data-map-area style=${{ padding: theme.spacing.medium.padding }}>
          ${
            maps.map
              ? html`<${EditableMap}
                  key=${`${maps.openId}:${maps.generation}`}
                  map=${maps.map}
                  tiles=${tiles ?? []}
                  props=${props ?? []}
                  onChange=${maps.edit}
                  drawTile=${picked}
                  drawProp=${pickedProp}
                  drawPropRotation=${propRotation}
                  onDrawPropRotation=${setPropRotation}
                  onPickProp=${setPickedProp}
                  drawRotation=${drawRotation}
                  onSelectionCount=${setSelectedCount}
                  onDrawRotation=${setDrawRotation}
                  tilted=${tilted}
                  onTilted=${setTilted}
                  heightShade=${heightShade}
                  onHeightShade=${setHeightShade}
                  deselect=${deselect}
                  visibility=${visibility}
                  onVisibility=${changeVisibility}
                  onPickTile=${setPicked}
                  layer=${layer}
                  onView=${(v) => {
                    mapView.current = v
                  }}
                  createView=${createView}
                />`
              : html`<div class=${emptyMapClass()} data-no-map>
                  <${Caption}
                    >Open a map from the list on the left, or start one with New
                    Map in its menu.<//
                  >
                </div>`
          }
          <${DockedColumn}
            title=${LAYERS.find((l) => l.id === layer).label}
            side="right"
            width=${width}
            onResize=${resize}
            data-library-column
            data-layer=${layer}
            actions=${
              (layer === 'tiles' &&
                html`<${PanelMenuButton}
                  label="tile library actions"
                  items=${menuItems}
                  color="transparent"
                  data-library-menu
                />`) ||
              (layer === 'props' &&
                html`<${PanelMenuButton}
                  label="props library actions"
                  items=${propItems}
                  color="transparent"
                  data-library-menu
                />`)
            }
          >
            ${
              layer === 'tiles'
                ? html`<${TileLibraryPanel}
                    tiles=${tiles}
                    error=${error}
                    picked=${picked}
                    onPick=${(tile) => {
                      setPicked(tile.id)
                      deselectMap()
                    }}
                    onLibraryChanged=${refresh}
                    onDropFiles=${dropInto(setDroppedTiles, setTableMode)}
                    onManage=${(tile) => {
                      setTableOnly(tile.id)
                      setTableMode('manage')
                    }}
                    heightShade=${heightShade}
                    onHeightShade=${setHeightShade}
                  />`
                : layer === 'labels'
                  ? html`<${LabelsPanel}
                      map=${maps.map}
                      hidden=${!visibility.labels}
                      onChange=${maps.edit}
                      onCenter=${(label) =>
                        mapView.current?.centerOn({
                          x: label.x,
                          y: label.y,
                          w: 0,
                          d: 0,
                        })}
                    />`
                  : html`<${TileLibraryPanel}
                      kind="props"
                      tiles=${props}
                      error=${propsError}
                      picked=${pickedProp}
                      onPick=${(prop) => {
                        setPickedProp(prop.id)
                        deselectMap()
                      }}
                      onLibraryChanged=${refreshProps}
                      onDropFiles=${dropInto(setDroppedProps, setPropTableMode)}
                      onManage=${(prop) => {
                        setPropTableOnly(prop.id)
                        setPropTableMode('manage')
                      }}
                    />`
            }
          <//>
        </div>
      </div>
      <${PlacedTilesPanel}
        isOpen=${placedOpen}
        onClose=${() => setPlacedOpen(false)}
        mapOpen=${Boolean(maps.map)}
        usage=${placed}
      />
      <${ImportTilesModal}
        isOpen=${tableMode !== null}
        manage=${tableMode === 'manage'}
        existing=${tiles ?? []}
        files=${tableMode === 'import' ? droppedTiles : null}
        only=${tableOnly ? [tableOnly] : null}
        onClose=${() => {
          setTableMode(null)
          setTableOnly(null)
          setDroppedTiles(null)
        }}
        onSaved=${refresh}
        onDeleted=${(ids) => {
          if (ids.includes(picked)) setPicked(null)
          refresh()
        }}
      />
      <${ImportTilesModal}
        kind="props"
        isOpen=${propTableMode !== null}
        manage=${propTableMode === 'manage'}
        existing=${props ?? []}
        files=${propTableMode === 'import' ? droppedProps : null}
        only=${propTableOnly ? [propTableOnly] : null}
        onClose=${() => {
          setPropTableMode(null)
          setPropTableOnly(null)
          setDroppedProps(null)
        }}
        onSaved=${refreshProps}
        onDeleted=${(ids) => {
          if (ids.includes(pickedProp)) setPickedProp(null)
          refreshProps()
        }}
      />
      <div
        class=${statusBarClass(theme)}
        role="status"
        aria-live="polite"
        data-status-bar
      >
        <${Caption} data-tile-info
          >${
            layer === 'labels'
              ? labelInfo(maps.map ? labelsOf(maps.map).length : 0)
              : layer === 'props'
                ? propInfo({
                    selected: maps.map ? selectedCount : 0,
                    drawing:
                      (pickedProp && props?.find((p) => p.id === pickedProp)) ||
                      null,
                    rotation: propRotation,
                  })
                : tileInfo({
                    selected: maps.map ? selectedCount : 0,
                    drawing:
                      (picked && tiles?.find((t) => t.id === picked)) || null,
                    rotation: drawRotation,
                  })
          }<//
        >
        <${Caption} data-save-note>${maps.note}<//>
      </div>
      <${MapConflictModal} maps=${maps} />
      <${MapHistoryModal}
        entry=${historyOf}
        tiles=${tiles ?? []}
        props=${props ?? []}
        api=${mapsApi ?? DEFAULT_MAPS_API}
        history=${maps.history}
        restore=${maps.restoreVersion}
        onClose=${() => setHistoryOf(null)}
      />
      <${ModalPanelHost} registry=${registry} />
      <${ContextMenuHost} />
    </div>
  `
}
