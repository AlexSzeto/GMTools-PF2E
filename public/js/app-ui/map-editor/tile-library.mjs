/**
 * The tile library panel of the map editor: a filter line and a square grid
 * of the campaign's tiles, as the Images panel lays out images. Clicking a
 * tile picks it to draw with, and dragging it onto the map places one copy
 * (`TILE_DRAG_TYPE`). The Props list is the same panel over the props
 * library (`kind="props"`, `LIBRARY_KINDS`): no Define Edges, and its
 * summary shows the scaled footprint and the scale.
 */
import { html } from 'htm/preact'
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { showDialog } from '../../custom-ui/overlays/dialog.mjs'
import {
  TooltipContext,
  tooltipHandlers,
} from '../../custom-ui/overlays/tooltip.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { scrollingList } from '../scroll-list.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { dropAreaBorder } from '../workspace/drop-area.mjs'
import { edgeShape } from './tile-edges.mjs'
import { TileEdgesModal } from './tile-edges-modal.mjs'
import { PropPropertiesModal } from './prop-properties-modal.mjs'
import { TileOrbitModal } from './tile-orbit-modal.mjs'
import { propSize } from './map-model.mjs'
import { deleteProp } from './props-api.mjs'
import { TILE_CATEGORIES } from './tile-names.mjs'
import { deleteTile } from './tiles-api.mjs'
import {
  loadPropGeometry,
  loadTileGeometry,
  thumbKey,
  tileThumb,
} from './tile-thumbs.mjs'
import { SearchInput } from '../search-input.mjs'
import { withDrawnColor } from './color-palette.mjs'

/** The drag data type a tile dragged from the list carries: its id. */
export const TILE_DRAG_TYPE = 'application/x-gmtools-tile'

/** The drag data type a prop dragged from the Props list carries: its id. */
export const PROP_DRAG_TYPE = 'application/x-gmtools-prop'

/** A grid cell's least width, as the Images panel's (`IMAGE_THUMB_SIZE`). */
const THUMB_SIZE = '96px'

/**
 * A lookup from a filter word to the category it names ("wall" and
 * "walls" both name Walls).
 */
function categoryWords(categories) {
  const words = new Map(categories.map((c) => [c.toLowerCase(), c]))
  return (word) => words.get(word) ?? words.get(`${word}s`) ?? null
}

/** The props' own categories, by name: props type theirs freely. */
export function propCategories(props) {
  return [
    ...new Set(props.map((p) => p.category?.trim()).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b))
}

/**
 * The tiles a filter line keeps, in library order: by category in
 * `categories` order (`TILE_CATEGORIES` for tiles), then by name, with
 * tiles owned 0 last. A word that names a category keeps that category;
 * every other word must appear in the name, category, set, shape or code.
 *
 * @param {object[]} tiles
 * @param {string} text
 * @param {string[]} [categories] - for props, `propCategories(props)`
 */
export function filterTiles(tiles, text = '', categories = TILE_CATEGORIES) {
  const categoryOfWord = categoryWords(categories)
  const words = String(text).toLowerCase().split(/\s+/).filter(Boolean)
  const wanted = new Set(words.map(categoryOfWord).filter(Boolean))
  const terms = words.filter((word) => !categoryOfWord(word))
  const kept = tiles.filter((tile) => {
    if (wanted.size > 0 && !wanted.has(tile.category)) return false
    const haystack = [tile.name, tile.category, tile.set, tile.shape, tile.code]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return terms.every((word) => haystack.includes(word))
  })
  const rank = (tile) => {
    const i = categories.indexOf(tile.category)
    return i < 0 ? categories.length : i
  }
  return kept.sort(
    (a, b) =>
      Number(a.owned === 0) - Number(b.owned === 0) ||
      rank(a) - rank(b) ||
      String(a.name).localeCompare(String(b.name)),
  )
}

/** A tile's footprint and the shape of its edges (`edgeShape`), as the grid shows it. */
export function tileSummary(tile) {
  const size = `${tile.width} × ${tile.depth}`
  const shape = edgeShape(tile.edges)
  return shape ? `${size} · ${shape}` : size
}

/** A prop's footprint at its scale and the scale: "2 × 1 · 150%". */
export function propSummary(prop) {
  return `${propSize(prop)} · ${prop.scale ?? 100}%`
}

/**
 * What differs between the tile library and the props library in the list
 * and its menu.
 */
export const LIBRARY_KINDS = Object.freeze({
  tiles: {
    noun: 'tile',
    plural: 'tiles',
    title: 'Tile',
    folder: 'tiles',
    dragType: TILE_DRAG_TYPE,
    edges: true,
    properties: false,
    summary: tileSummary,
    categories: () => TILE_CATEGORIES,
    remove: deleteTile,
    loadGeometry: loadTileGeometry,
    thumbPrefix: '',
    filterId: 'tile-library-filter',
    placeholder: 'name, category, set or shape',
    empty:
      'No tiles yet. Import Tiles in the menu reads OpenLOCK STL files into this campaign.',
  },
  props: {
    noun: 'prop',
    plural: 'props',
    title: 'Prop',
    folder: 'props',
    dragType: PROP_DRAG_TYPE,
    edges: false,
    properties: true,
    summary: propSummary,
    categories: propCategories,
    remove: deleteProp,
    loadGeometry: loadPropGeometry,
    thumbPrefix: 'prop:',
    filterId: 'prop-library-filter',
    placeholder: 'name, category or set',
    empty:
      'No props yet. Import Props in the menu reads STL files into this campaign.',
  },
})

function panelClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    /* The panel fills its column; only the tiles scroll, under a still
       filter, as Search Documents' and Search Rules' results do. */
    height: 100%;
    min-height: 0;
    & > :not(.grid) {
      flex: none;
    }
    & > .grid {
      flex: 1 1 auto;
      min-height: 0;
      align-content: start;
    }
    & .grid {
      list-style: none;
      margin: 0;
      padding: 0;
      ${scrollingList(theme)}
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(${THUMB_SIZE}, 1fr));
      gap: ${theme.spacing.small.gap};
    }
    & .pick {
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.tiny.gap};
      width: 100%;
      padding: ${theme.spacing.small.padding};
      border: 2px solid transparent;
      border-radius: ${theme.border.radius.small};
      background: ${theme.colors.background.secondary};
      cursor: pointer;
      font-family: inherit;
      font-size: ${theme.typography.fontSize.small};
      color: ${theme.colors.text.primary};
      text-align: left;
    }
    /* The workspace's Images and Audio lists: an outline under the pointer,
       the primary colour's outline when picked. */
    & .pick:hover,
    & .pick:focus-visible {
      border-color: ${theme.colors.border.focus};
      outline: none;
    }
    & .pick[aria-pressed='true'] {
      border-color: ${theme.colors.primary.background};
    }
    & .pick .name,
    & .pick .summary {
      display: block;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    & .pick .summary {
      color: ${theme.colors.text.secondary};
    }
    & .pick .thumb-wrap {
      display: block;
    }
    & .pick .unowned {
      opacity: 0.6;
    }
    & .thumb {
      width: 100%;
      aspect-ratio: 1;
      object-fit: contain;
      border-radius: ${theme.border.radius.tiny};
    }
    /* A square still drawing, or with no WebGL, shows as a faint block. */
    & .thumb[data-thumb-pending] {
      display: block;
      background: ${theme.colors.background.secondary};
    }
  `
}

/** A tile's (or prop's) thumbnail, drawn when it is first shown. */
function TileThumb({ tile, loadGeometry, prefix }) {
  const [src, setSrc] = useState(null)
  useEffect(() => {
    let live = true
    tileThumb(tile, loadGeometry, prefix).then((url) => live && setSrc(url))
    return () => {
      live = false
    }
    // Whatever the thumbnail is drawn from, water included.
  }, [thumbKey(tile, prefix)])
  return src
    ? html`<img class="thumb" src=${src} alt="" draggable="false" />`
    : html`<span class="thumb" aria-hidden="true" data-thumb-pending></span>`
}

/**
 * @param {{
 *   tiles: object[]|null,
 *   picked?: string|null,
 *   onPick?: (tile: object) => void,
 *   error?: string,
 *   loadGeometry?: (id: string) => Promise<import('three').BufferGeometry>,
 *   onLibraryChanged?: (info?: object) => void,
 *   removeTile?: (id: string) => Promise<void>,
 *   edgesModalProps?: object,
 *   propertiesModalProps?: object,
 *   orbitModalProps?: object,
 *   onDropFiles?: (files: File[]) => void,
 *   onManage?: (tile: object) => void,
 *   kind?: 'tiles'|'props',
 * }} props - `kind` picks the library (`LIBRARY_KINDS`): for props, `tiles`
 *   is the props and `picked` the drawing prop. `tiles` null while they load; `picked` is the id of the tile
 *   to draw with; a newly picked tile is scrolled into view, clearing a
 *   filter that hides it (an Alt+Click on the map). A right-click on a tile
 *   offers **Orbit View / Define Water** (a prop: **Orbit View**), **Define
 *   Edges / Multicolor** (a prop: **Edit Properties**) and **Delete** (after asking);
 *   `onLibraryChanged` hears a Define Water, Define Edges or Edit Properties
 *   save (with the stored info) or a delete. `loadGeometry` loads a model,
 *   `removeTile` deletes a tile, and `edgesModalProps`,
 *   `propertiesModalProps` and `orbitModalProps` go to the Define Edges,
 *   Edit Properties and Orbit View modals (stand-ins in tests). Files dragged from the
 *   computer onto the panel outline it, and a drop hands them to
 *   `onDropFiles` (the page opens the Import modal with them). With
 *   `onManage` the right-click menu also has **Manage Tile** (a prop:
 *   **Manage Prop**), which hands it the item. Tiles' thumbnails and
 *   Orbit View show them in their map colour (`withDrawnColor`: Floors
 *   brighter); Orbit View is handed the stored tile, which it saves.
 */
export function TileLibraryPanel({
  tiles,
  picked = null,
  onPick = () => {},
  error = '',
  loadGeometry,
  onLibraryChanged = () => {},
  removeTile,
  edgesModalProps = {},
  propertiesModalProps = {},
  orbitModalProps = {},
  onDropFiles = null,
  onManage = null,
  kind = 'tiles',
}) {
  const tip = useContext(TooltipContext)
  const theme = currentTheme.value
  const look = LIBRARY_KINDS[kind]
  const remover = removeTile ?? look.remove
  const thumbLoader = loadGeometry ?? look.loadGeometry
  const [text, setText] = useState('')
  const shown = useMemo(
    () => filterTiles(tiles ?? [], text, look.categories(tiles ?? [])),
    [tiles, text, kind],
  )
  const panel = useRef(null)
  // The picked tile still to bring into view (an Alt+Click on the map).
  const reveal = useRef(null)

  // A newly picked tile is shown: a filter that hides it is cleared.
  useEffect(() => {
    if (!picked) return
    reveal.current = picked
    if (!shown.some((tile) => tile.id === picked)) setText('')
  }, [picked])

  // Then it is scrolled into view, once it is in the list.
  useEffect(() => {
    const id = reveal.current
    if (!id) return
    const button = [
      ...(panel.current?.querySelectorAll('[data-entry]') ?? []),
    ].find((el) => el.dataset.entry === id)
    if (!button) return
    reveal.current = null
    button.scrollIntoView?.({ block: 'nearest' })
  }, [picked, shown])
  // The tile in the Orbit View modal, or null.
  const [orbiting, setOrbiting] = useState(null)
  // The tile in the Define Edges modal, or null.
  const [edging, setEdging] = useState(null)
  // The prop in the Edit Properties modal, or null.
  const [editing, setEditing] = useState(null)
  // A delete that failed.
  const [deleteError, setDeleteError] = useState('')
  // Files from the computer are being dragged over the panel.
  const [fileOver, setFileOver] = useState(false)
  // Only files take the drop: a tile dragged from the grid is not one.
  const carriesFiles = (e) =>
    Boolean(onDropFiles) && [...(e.dataTransfer?.types ?? [])].includes('Files')

  async function remove(tile) {
    const choice = await showDialog(
      `Delete ${tile.name}? It leaves the library, and the files move to the campaign's deleted/${look.folder} folder. Maps that use it show it as missing.`,
      `Delete ${look.title}`,
      ['Delete', 'Cancel'],
    )
    if (choice !== 'Delete') return
    setDeleteError('')
    try {
      await remover(tile.id)
      onLibraryChanged()
    } catch (e) {
      setDeleteError(`Could not delete ${tile.name}: ${e.message}`)
    }
  }
  const menu = (event, tile) => {
    event.preventDefault()
    showContextMenu({
      x: event.clientX,
      y: event.clientY,
      items: [
        {
          id: 'orbit',
          label: look.edges ? 'Orbit View / Define Water' : 'Orbit View',
          icon: 'eye',
          run: () => setOrbiting(tile),
        },
        ...(look.edges
          ? [
              {
                id: 'edges',
                label: 'Define Edges / Multicolor',
                icon: 'border-outer',
                run: () => setEdging(tile),
              },
            ]
          : []),
        ...(look.properties
          ? [
              {
                id: 'properties',
                label: 'Edit Properties',
                icon: 'edit',
                run: () => setEditing(tile),
              },
            ]
          : []),
        ...(onManage
          ? [
              {
                id: 'manage',
                label: `Manage ${look.title}`,
                icon: 'edit',
                run: () => onManage(tile),
              },
            ]
          : []),
        {
          id: 'delete',
          label: 'Delete',
          icon: 'trash',
          dividerBefore: true,
          run: () => remove(tile),
        },
      ],
    })
  }
  return html`
    <div
      class=${panelClass(theme)}
      ref=${panel}
      data-tile-library
      data-library-kind=${kind}
      data-file-over=${fileOver ? '' : undefined}
      style=${
        onDropFiles
          ? {
              border: dropAreaBorder(theme, fileOver),
              borderRadius: theme.border.radius.small,
            }
          : undefined
      }
      onDragOver=${(e) => {
        if (!carriesFiles(e)) return
        e.preventDefault()
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
        setFileOver(true)
      }}
      onDragLeave=${(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFileOver(false)
      }}
      onDrop=${(e) => {
        if (!carriesFiles(e)) return
        e.preventDefault()
        setFileOver(false)
        const files = [...(e.dataTransfer?.files ?? [])]
        if (files.length) onDropFiles(files)
      }}
    >
      <${SearchInput}
        label="Filter"
        id=${look.filterId}
        widthScale="full"
        size="small"
        placeholder=${look.placeholder}
        value=${text}
        onInput=${(e) => setText(e.target.value)}
        onClear=${() => setText('')}
      />
      <${ErrorPanel} error=${error || deleteError} />
      ${
        tiles === null &&
        !error &&
        html`<${Caption}>Loading ${look.plural}…<//>`
      }
      ${
        tiles?.length === 0 && html`<${Caption} data-no-tiles>${look.empty}<//>`
      }
      ${
        tiles?.length > 0 &&
        shown.length === 0 &&
        html`<${Caption}>No ${look.noun} matches.<//>`
      }
      ${
        shown.length > 0 &&
        html`<ul
          class="grid"
          data-results-scroll
          aria-label=${kind === 'props' ? 'Props' : 'Tiles'}
        >
          ${shown.map(
            (tile) =>
              html`<li key=${tile.id}>
                <button
                  type="button"
                  class="pick"
                  data-entry=${tile.id}
                  data-tile=${kind === 'tiles' ? tile.id : undefined}
                  data-prop=${kind === 'props' ? tile.id : undefined}
                  aria-pressed=${tile.id === picked}
                  draggable="true"
                  onDragStart=${(e) => {
                    e.dataTransfer?.setData(look.dragType, tile.id)
                    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy'
                  }}
                  ...${tooltipHandlers(
                    tip,
                    [tile.category, tile.set].filter(Boolean).join(' · '),
                  )}
                  onClick=${() => onPick(tile)}
                  onContextMenu=${(e) => menu(e, tile)}
                >
                  <span class="name">${tile.name}</span>
                  <span
                    class=${tile.owned === 0 ? 'thumb-wrap unowned' : 'thumb-wrap'}
                  >
                    <${TileThumb}
                      tile=${kind === 'tiles' ? withDrawnColor(tile) : tile}
                      loadGeometry=${thumbLoader}
                      prefix=${look.thumbPrefix}
                    />
                  </span>
                  <span class="summary">${look.summary(tile)}</span>
                </button>
              </li>`,
          )}
        </ul>`
      }
      <${TileOrbitModal}
        tile=${orbiting}
        defineWater=${kind === 'tiles'}
        onSaved=${onLibraryChanged}
        onClose=${() => setOrbiting(null)}
        onEdges=${
          look.edges
            ? () => {
                setEdging(orbiting)
                setOrbiting(null)
              }
            : null
        }
        onProperties=${
          look.properties
            ? () => {
                setEditing(orbiting)
                setOrbiting(null)
              }
            : null
        }
        loadGeometry=${thumbLoader}
        ...${orbitModalProps}
      />
      ${
        edging &&
        html`<${TileEdgesModal}
          key=${edging.id}
          tile=${edging}
          onClose=${() => setEdging(null)}
          onSaved=${onLibraryChanged}
          onOrbit=${() => {
            setOrbiting(edging)
            setEdging(null)
          }}
          ...${loadGeometry ? { loadGeometry } : {}}
          ...${edgesModalProps}
        />`
      }
      ${
        editing &&
        html`<${PropPropertiesModal}
          key=${editing.id}
          prop=${editing}
          onClose=${() => setEditing(null)}
          onSaved=${onLibraryChanged}
          onOrbit=${() => {
            setOrbiting(editing)
            setEditing(null)
          }}
          loadGeometry=${thumbLoader}
          ...${propertiesModalProps}
        />`
      }
    </div>
  `
}
