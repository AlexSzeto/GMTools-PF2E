/**
 * The tile library panel of the map editor: a filter line and a square grid
 * of the campaign's tiles, as the Images panel lays out images. Clicking a
 * tile picks it to draw with, and dragging it onto the map places one copy
 * (`TILE_DRAG_TYPE`).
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
import { Caption } from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { edgeShape } from './tile-edges.mjs'
import { TileEdgesModal } from './tile-edges-modal.mjs'
import { TileOrbitModal } from './tile-orbit-modal.mjs'
import { TILE_CATEGORIES } from './tile-names.mjs'
import { deleteTile } from './tiles-api.mjs'
import { tileThumb } from './tile-thumbs.mjs'
import { SearchInput } from '../search-input.mjs'

/** The drag data type a tile dragged from the list carries: its id. */
export const TILE_DRAG_TYPE = 'application/x-gmtools-tile'

/** A grid cell's least width, as the Images panel's (`IMAGE_THUMB_SIZE`). */
const THUMB_SIZE = '96px'

const CATEGORY_WORDS = new Map(TILE_CATEGORIES.map((c) => [c.toLowerCase(), c]))

/** The category a filter word names ("wall" and "walls" both name Walls). */
function categoryOfWord(word) {
  return CATEGORY_WORDS.get(word) ?? CATEGORY_WORDS.get(`${word}s`) ?? null
}

/**
 * The tiles a filter line keeps, in library order: by category in
 * `TILE_CATEGORIES` order, then by name, with tiles owned 0 last. A word
 * that names a category keeps that category; every other word must appear
 * in the name, category, set, shape or code.
 *
 * @param {object[]} tiles
 * @param {string} text
 */
export function filterTiles(tiles, text = '') {
  const words = String(text).toLowerCase().split(/\s+/).filter(Boolean)
  const categories = new Set(words.map(categoryOfWord).filter(Boolean))
  const terms = words.filter((word) => !categoryOfWord(word))
  const kept = tiles.filter((tile) => {
    if (categories.size > 0 && !categories.has(tile.category)) return false
    const haystack = [tile.name, tile.category, tile.set, tile.shape, tile.code]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return terms.every((word) => haystack.includes(word))
  })
  const rank = (tile) => {
    const i = TILE_CATEGORIES.indexOf(tile.category)
    return i < 0 ? TILE_CATEGORIES.length : i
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
      overflow-y: auto;
      align-content: start;
    }
    & .grid {
      list-style: none;
      margin: 0;
      padding: 0;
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
      border: none;
      border-radius: ${theme.border.radius.small};
      background: transparent;
      cursor: pointer;
      font-family: inherit;
      font-size: ${theme.typography.fontSize.small};
      color: ${theme.colors.text.secondary};
      text-align: left;
    }
    /* The workspace's list highlight (the documents list): tertiary when
       picked, the hover background under the pointer. */
    & .pick[aria-pressed='true'] {
      color: ${theme.colors.text.primary};
      background: ${theme.colors.background.tertiary};
    }
    & .pick:hover,
    & .pick:focus-visible {
      color: ${theme.colors.text.primary};
      background: ${theme.colors.background.hover};
      outline: none;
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

/** A tile's thumbnail, drawn when it is first shown. */
function TileThumb({ tile }) {
  const [src, setSrc] = useState(null)
  useEffect(() => {
    let live = true
    tileThumb(tile).then((url) => live && setSrc(url))
    return () => {
      live = false
    }
  }, [tile.id, tile.colors?.[0], tile.triangles])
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
 * }} props - `tiles` null while they load; `picked` is the id of the tile
 *   to draw with; a newly picked tile is scrolled into view, clearing a
 *   filter that hides it (an Alt+Click on the map). A right-click on a tile
 *   offers **Orbit View**, **Define Edges** and **Delete** (after asking);
 *   `onLibraryChanged` hears a Define Edges save (with the stored info) or
 *   a delete. `loadGeometry` loads a model, `removeTile` deletes a tile and
 *   `edgesModalProps` go to the Define Edges modal (stand-ins in tests).
 */
export function TileLibraryPanel({
  tiles,
  picked = null,
  onPick = () => {},
  error = '',
  loadGeometry,
  onLibraryChanged = () => {},
  removeTile = deleteTile,
  edgesModalProps = {},
}) {
  const tip = useContext(TooltipContext)
  const theme = currentTheme.value
  const [text, setText] = useState('')
  const shown = useMemo(() => filterTiles(tiles ?? [], text), [tiles, text])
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
      ...(panel.current?.querySelectorAll('[data-tile]') ?? []),
    ].find((el) => el.dataset.tile === id)
    if (!button) return
    reveal.current = null
    button.scrollIntoView?.({ block: 'nearest' })
  }, [picked, shown])
  // The tile in the Orbit View modal, or null.
  const [orbiting, setOrbiting] = useState(null)
  // The tile in the Define Edges modal, or null.
  const [edging, setEdging] = useState(null)
  // A delete that failed.
  const [deleteError, setDeleteError] = useState('')

  async function remove(tile) {
    const choice = await showDialog(
      `Delete ${tile.name}? It leaves the library, and the files move to the campaign's deleted/tiles folder. Maps that use it show it as missing.`,
      'Delete Tile',
      ['Delete', 'Cancel'],
    )
    if (choice !== 'Delete') return
    setDeleteError('')
    try {
      await removeTile(tile.id)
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
          label: 'Orbit View',
          icon: 'eye',
          run: () => setOrbiting(tile),
        },
        {
          id: 'edges',
          label: 'Define Edges',
          icon: 'border-outer',
          run: () => setEdging(tile),
        },
        {
          id: 'delete',
          label: 'Delete',
          icon: 'trash',
          run: () => remove(tile),
        },
      ],
    })
  }
  return html`
    <div class=${panelClass(theme)} ref=${panel} data-tile-library>
      <${SearchInput}
        label="Filter"
        id="tile-library-filter"
        widthScale="full"
        size="small"
        placeholder="name, category, set or shape"
        value=${text}
        onInput=${(e) => setText(e.target.value)}
        onClear=${() => setText('')}
      />
      <${ErrorPanel} error=${error || deleteError} />
      ${tiles === null && !error && html`<${Caption}>Loading tiles…<//>`}
      ${
        tiles?.length === 0 &&
        html`<${Caption} data-no-tiles
          >No tiles yet. Import Tiles in the menu reads OpenLOCK STL files into
          this campaign.<//
        >`
      }
      ${
        tiles?.length > 0 &&
        shown.length === 0 &&
        html`<${Caption}>No tile matches.<//>`
      }
      ${
        shown.length > 0 &&
        html`<ul class="grid" data-results-scroll aria-label="Tiles">
          ${shown.map(
            (tile) =>
              html`<li key=${tile.id}>
                <button
                  type="button"
                  class="pick"
                  data-tile=${tile.id}
                  aria-pressed=${tile.id === picked}
                  draggable="true"
                  onDragStart=${(e) => {
                    e.dataTransfer?.setData(TILE_DRAG_TYPE, tile.id)
                    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy'
                  }}
                  ...${tooltipHandlers(
                    tip,
                    `${tile.category}${tile.set ? ` · ${tile.set}` : ''}`,
                  )}
                  onClick=${() => onPick(tile)}
                  onContextMenu=${(e) => menu(e, tile)}
                >
                  <span class="name">${tile.name}</span>
                  <span
                    class=${tile.owned === 0 ? 'thumb-wrap unowned' : 'thumb-wrap'}
                  >
                    <${TileThumb} tile=${tile} />
                  </span>
                  <span class="summary">${tileSummary(tile)}</span>
                </button>
              </li>`,
          )}
        </ul>`
      }
      <${TileOrbitModal}
        tile=${orbiting}
        onClose=${() => setOrbiting(null)}
        onEdges=${() => {
          setEdging(orbiting)
          setOrbiting(null)
        }}
        ...${loadGeometry ? { loadGeometry } : {}}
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
    </div>
  `
}
