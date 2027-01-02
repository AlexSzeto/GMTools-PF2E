/**
 * Import Tiles: the GM drops a batch of OpenLOCK STL files; each is read
 * and simplified in the browser (tile-model.mjs), its file name gives the
 * first guesses (tile-names.mjs), and a review table lets the GM correct
 * name, category, set, footprint, colour and owned count before the
 * tiles are saved to the campaign. Ticking rows mass edits them: a change to
 * a column that several tiles can share (category, set, colour, owned) in a
 * ticked row applies to every ticked row, and the rest is disabled.
 *
 * Managing (`manage`), the same table starts with the campaign's tiles and
 * gains a filter and Delete: Save Tiles sends the edited tiles' info, and
 * any newly read file's model and info.
 *
 * Import Props and Manage Props are the same table over the props library
 * (`kind="props"`): category is free text, a Scale column is mass edited
 * like category, and the footprint is read only, the model's at its scale.
 */
import { html } from 'htm/preact'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Checkbox } from '../../custom-ui/io/checkbox.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { showDialog } from '../../custom-ui/overlays/dialog.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { scrollingList } from '../scroll-list.mjs'
import {
  Caption,
  HorizontalLayout,
  VerticalLayout,
} from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { MODAL_ACTIONS_STYLE } from '../modal-actions.mjs'
import { dropAreaHint } from '../workspace/drop-area.mjs'
import { parseTileFileName, TILE_CATEGORIES } from './tile-names.mjs'
import { stlToTile, tileToGlb } from './tile-model.mjs'
import { propSize, scalePercent, SQUARES_PER_INCH } from './map-model.mjs'
import { NO_ROTATION, orientedSize } from './prop-orientation.mjs'
import { deleteProp, saveProp, savePropInfo } from './props-api.mjs'
import { filterTiles, propCategories } from './tile-library.mjs'
import { TilePreview } from './tile-preview.mjs'
import { loadPropGeometry, loadTileGeometry } from './tile-thumbs.mjs'
import { deleteTile, saveTile, saveTileInfo } from './tiles-api.mjs'
import { SearchInput } from '../search-input.mjs'
import { ColorField, drawnColor } from './color-palette.mjs'
import { loadFilamentPalette } from './palette-api.mjs'
import { DEFAULT_WATER_COLOR } from './tile-water.mjs'

/** Colour a new tile starts with. */
export const DEFAULT_TILE_COLOR = '#8c8c8c'

const CATEGORY_OPTIONS = TILE_CATEGORIES.map((c) => ({ label: c, value: c }))

/** Whether a dropped file is a model this screen reads. */
export function isStlFile(file) {
  return /\.stl$/i.test(file?.name ?? '')
}

/** A whole number from a field, kept between `min` and `max`. */
function wholeNumber(value, min, max) {
  const n = Math.round(Number(value))
  if (!Number.isFinite(n)) return min
  return Math.min(max, Math.max(min, n))
}

/**
 * The review row for one read file. A tile already in the campaign keeps
 * its stored name, colour and owned count, and its edges while its
 * footprint is the same.
 */
export function rowFor(file, model, glb, existing) {
  const parsed = parseTileFileName(file.name)
  return {
    key: parsed.id,
    id: parsed.id,
    recognized: parsed.recognized,
    replaces: Boolean(existing),
    geometry: model.geometry,
    glb,
    selected: false,
    error: '',
    info: {
      name: existing?.name ?? parsed.name,
      sourceName: parsed.sourceName,
      code: parsed.code,
      set: existing?.set ?? parsed.set,
      shape: parsed.shape,
      category: existing?.category ?? parsed.category,
      width: model.width,
      depth: model.depth,
      colors: existing?.colors ?? [DEFAULT_TILE_COLOR],
      ...(existing?.paletteColors
        ? { paletteColors: existing.paletteColors }
        : {}),
      owned: existing?.owned ?? 1,
      triangles: model.triangles,
      sourceTriangles: model.sourceTriangles,
      // Edges only fit the footprint they were set on.
      ...(existing?.edges &&
      existing.width === model.width &&
      existing.depth === model.depth
        ? { edges: existing.edges }
        : {}),
      ...(existing?.water ? { water: existing.water } : {}),
      // Painted squares, like edges, only fit the footprint they were set on.
      ...(existing?.painted &&
      existing.width === model.width &&
      existing.depth === model.depth
        ? { painted: existing.painted }
        : {}),
    },
  }
}

/** Rounded to two decimals. */
function twoDecimals(n) {
  return Math.round(n * 100) / 100
}

/** "wooden table long" → "Wooden Table Long". */
function capitalized(text) {
  return text.replace(
    /(^|\s)(\p{Ll})/gu,
    (_, space, ch) => space + ch.toUpperCase(),
  )
}

/**
 * The review row for one read prop file. A prop already in the campaign
 * keeps its stored name, category, set, colour, owned count, scale and
 * base rotation; the footprint is always the model's own as it stands
 * (after the base rotation), unscaled, to two decimals.
 */
export function propRowFor(file, model, glb, existing) {
  const parsed = parseTileFileName(file.name)
  const baseRotation = existing?.baseRotation ?? NO_ROTATION
  // The footprint is the model's as it stands, after its base rotation.
  const size = model.size
    ? orientedSize(baseRotation, model.size)
    : {
        x: model.width / SQUARES_PER_INCH,
        z: model.depth / SQUARES_PER_INCH,
      }
  return {
    key: parsed.id,
    id: parsed.id,
    recognized: true,
    replaces: Boolean(existing),
    geometry: model.geometry,
    glb,
    selected: false,
    error: '',
    info: {
      name: existing?.name ?? capitalized(parsed.name),
      sourceName: parsed.sourceName,
      code: parsed.recognized ? parsed.code : '',
      set: existing?.set ?? (parsed.recognized ? parsed.set : ''),
      shape: parsed.recognized ? parsed.shape : '',
      category: existing?.category ?? '',
      width: Math.max(0.01, twoDecimals(size.x * SQUARES_PER_INCH)),
      depth: Math.max(0.01, twoDecimals(size.z * SQUARES_PER_INCH)),
      colors: existing?.colors ?? [DEFAULT_TILE_COLOR],
      ...(existing?.paletteColors
        ? { paletteColors: existing.paletteColors }
        : {}),
      scale: existing?.scale ?? 100,
      baseRotation: [...baseRotation],
      owned: existing?.owned ?? 1,
      triangles: model.triangles,
      sourceTriangles: model.sourceTriangles,
    },
  }
}

/** What differs between Import / Manage Tiles and Import / Manage Props. */
export const TABLE_KINDS = Object.freeze({
  tiles: {
    noun: 'tile',
    plural: 'tiles',
    title: 'Tiles',
    folder: 'tiles',
    rowFor,
    save: saveTile,
    saveInfo: saveTileInfo,
    remove: deleteTile,
    loadGeometry: loadTileGeometry,
    categories: () => TILE_CATEGORIES,
    filterId: 'manage-tiles-filter',
    placeholder: 'name, category, set or shape',
    shared: 'category, set, colour or owned',
  },
  props: {
    noun: 'prop',
    plural: 'props',
    title: 'Props',
    folder: 'props',
    rowFor: propRowFor,
    save: saveProp,
    saveInfo: savePropInfo,
    remove: deleteProp,
    loadGeometry: loadPropGeometry,
    categories: propCategories,
    filterId: 'manage-props-filter',
    placeholder: 'name, category or set',
    shared: 'category, set, colour, scale or owned',
  },
})

/** The table row for a tile already in the campaign (managing). */
export function rowForTile(tile) {
  const { id, ...info } = tile
  return {
    key: id,
    id,
    recognized: true,
    replaces: false,
    stored: true,
    edited: false,
    geometry: null,
    glb: null,
    selected: false,
    error: '',
    info,
  }
}

/**
 * Apply `change` to the info of every row `pick` chooses. `change` is the
 * fields to set, or a function from a row's info to them.
 */
export function editRows(rows, pick, change) {
  return rows.map((row) =>
    pick(row)
      ? {
          ...row,
          edited: true,
          info: {
            ...row.info,
            ...(typeof change === 'function' ? change(row.info) : change),
          },
        }
      : row,
  )
}

/** How tall the tiles table may grow before it scrolls inside itself. */
export const TILE_LIST_MAX_HEIGHT = 'min(45vh, 32rem)'

function scrollClass(theme) {
  return css`
    max-height: ${TILE_LIST_MAX_HEIGHT};
    ${scrollingList(theme)}
    min-width: 0;
  `
}

function tableClass(theme) {
  return css`
    width: 100%;
    border-collapse: separate;
    border-spacing: 0 ${theme.spacing.tiny.gap};
    font-size: ${theme.typography.fontSize.medium};
    & th {
      text-align: left;
      font-weight: normal;
      color: ${theme.colors.text.secondary};
      padding: 0 ${theme.spacing.tiny.gap};
      /* The column names stay in view while the rows scroll. */
      position: sticky;
      top: 0;
      z-index: 1;
      /* The modal's own background (custom-ui Modal draws it in card). */
      background: ${theme.colors.background.card};
    }
    & td {
      padding: ${theme.spacing.tiny.padding} ${theme.spacing.tiny.gap};
      vertical-align: middle;
    }
    & th:first-child,
    & td:first-child {
      padding-left: ${theme.spacing.small.padding};
    }
    & th:last-child,
    & td:last-child {
      padding-right: ${theme.spacing.small.padding};
    }
    & td:first-child {
      border-radius: ${theme.border.radius.medium} 0 0
        ${theme.border.radius.medium};
    }
    & td:last-child {
      border-radius: 0 ${theme.border.radius.medium}
        ${theme.border.radius.medium} 0;
    }
    & tr[data-row] {
      cursor: pointer;
    }
    & tr[data-row]:hover > td {
      background: ${theme.colors.background.hover};
    }
    & tr[data-previewed] > td {
      background: ${theme.colors.background.tertiary};
    }
    & .note {
      color: ${theme.colors.text.secondary};
      white-space: nowrap;
    }
  `
}

function dropClass(theme, over) {
  return css`
    border: ${dropAreaHint(theme, over)};
    border-radius: ${theme.border.radius.medium};
    padding: ${theme.spacing.medium.padding};
    background: ${theme.colors.background.secondary};
  `
}

const CONTROLS = 'input, button, label, [role="combobox"], [role="listbox"]'

/**
 * @param {{
 *   isOpen: boolean,
 *   onClose: () => void,
 *   existing?: object[],
 *   onSaved?: (saved: object[]) => void,
 *   readModel?: (file: File) => Promise<{ model: object, glb: ArrayBuffer }>,
 *   save?: (id: string, glb: ArrayBuffer, info: object) => Promise<object>,
 *   manage?: boolean,
 *   saveInfo?: (id: string, info: object) => Promise<object>,
 *   remove?: (id: string) => Promise<object>,
 *   onDeleted?: (ids: string[]) => void,
 *   loadGeometry?: (id: string) => Promise<object>,
 *   kind?: 'tiles'|'props',
 *   files?: File[]|null,
 *   only?: string[]|null,
 * }} props
 *   `files`, dropped on the library panel, are read into the list when
 *   the window opens with them, as Choose Files would. Each row ends in a
 *   delete button: a stored row is deleted after asking, an unsaved one
 *   leaves the list. `kind` picks the library (`TABLE_KINDS`); for props `existing` is the
 *   campaign's props and the save, delete and load calls default to theirs.
 *   `existing` is the campaign's tiles, so a re-import keeps their details.
 *   `readModel` and `save` default to the browser pipeline and the server.
 *   With `manage` the table starts with `existing` (Manage Tiles); `saveInfo`,
 *   `remove` and `loadGeometry` default to the server. With `only` too it
 *   starts with just those ids' entries (Manage Tile on one list item).
 */
export function ImportTilesModal({
  isOpen,
  onClose,
  existing = [],
  onSaved = () => {},
  readModel = readStlModel,
  save,
  manage = false,
  saveInfo,
  remove,
  onDeleted = () => {},
  loadGeometry,
  kind = 'tiles',
  loadPalette = loadFilamentPalette,
  files = null,
  only = null,
}) {
  const look = TABLE_KINDS[kind]
  save ??= look.save
  saveInfo ??= look.saveInfo
  remove ??= look.remove
  loadGeometry ??= look.loadGeometry
  const theme = currentTheme.value
  const [rows, setRows] = useState([])
  const [progress, setProgress] = useState('')
  const [skipped, setSkipped] = useState(0)
  const [over, setOver] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [previewKey, setPreviewKey] = useState(null)
  const [filter, setFilter] = useState('')
  const picker = useRef(null)

  // The filament palette for the colour fields, read when the window opens.
  const [palette, setPalette] = useState({ colors: [], error: '' })
  useEffect(() => {
    if (!isOpen) return
    let live = true
    loadPalette().then(
      (loaded) => live && setPalette({ colors: loaded.colors, error: '' }),
      (e) =>
        live &&
        setPalette({
          colors: [],
          error: `Could not load the filament palette: ${e.message}`,
        }),
    )
    return () => {
      live = false
    }
  }, [isOpen])

  // Managing starts from the campaign's tiles each time the window opens.
  // With `only`, just those entries, in that order.
  useEffect(() => {
    if (!isOpen || !manage) return
    const listed = only
      ? only.map((id) => existing.find((t) => t.id === id)).filter(Boolean)
      : existing
    setRows(listed.map(rowForTile))
  }, [isOpen, manage, only?.join('\n')])

  // Files dropped on the library panel are read as soon as the window opens.
  useEffect(() => {
    if (isOpen && files?.length) addFiles(files)
  }, [isOpen, files])

  const keysMatching = (text, list) =>
    new Set(
      filterTiles(
        list.map((row) => ({ ...row.info, id: row.key })),
        text,
        look.categories(list.map((row) => row.info)),
      ).map((tile) => tile.id),
    )
  const shownKeys = useMemo(
    () => (filter.trim() ? keysMatching(filter, rows) : null),
    [rows, filter],
  )
  const shown = shownKeys ? rows.filter((r) => shownKeys.has(r.key)) : rows

  const reading = Boolean(progress)
  const selected = rows.filter((row) => row.selected)
  const deletable = selected.filter((row) => row.stored)

  /** A new filter unticks the rows it hides, so edits reach only shown rows. */
  function applyFilter(text) {
    setFilter(text)
    if (!text.trim()) return
    const kept = keysMatching(text, rows)
    setRows((prev) =>
      prev.map((row) =>
        row.selected && !kept.has(row.key) ? { ...row, selected: false } : row,
      ),
    )
  }

  // A campaign tile's model is loaded when its row is first previewed.
  useEffect(() => {
    const row = rows.find((r) => r.key === previewKey)
    if (!row || row.geometry || !row.stored || row.glb) return undefined
    let live = true
    loadGeometry(row.id)
      .then((geometry) => {
        if (!live) return
        setRows((prev) =>
          prev.map((r) => (r.key === row.key ? { ...r, geometry } : r)),
        )
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [previewKey])

  async function addFiles(fileList) {
    const files = [...fileList]
    const stls = files.filter(isStlFile)
    setSkipped((n) => n + files.length - stls.length)
    setError('')
    const failed = []
    for (const [i, file] of stls.entries()) {
      setProgress(`reading ${i + 1} of ${stls.length}: ${file.name}`)
      try {
        const { model, glb } = await readModel(file)
        const id = parseTileFileName(file.name).id
        const row = look.rowFor(
          file,
          model,
          glb,
          existing.find((t) => t.id === id),
        )
        setRows((prev) => {
          const at = prev.findIndex((r) => r.key === row.key)
          if (at < 0) return [...prev, row]
          // A file for a tile already listed replaces that row in place.
          return prev.map((r, i) => (i === at ? row : r))
        })
        setPreviewKey((key) => key ?? row.key)
      } catch (e) {
        failed.push(`${file.name}: ${e.message}`)
      }
    }
    setProgress('')
    if (failed.length) setError(`Could not read ${failed.join('; ')}`)
  }

  function edit(key, change) {
    setRows((prev) => editRows(prev, (row) => row.key === key, change))
  }

  /** A change from a row's cell: every ticked row when it is ticked. */
  function editFrom(row, change) {
    if (row.selected) {
      setRows((prev) => editRows(prev, (r) => r.selected, change))
    } else {
      edit(row.key, change)
    }
  }

  /** Tick one row, or (key null) every shown row. */
  function select(key, on) {
    setRows((prev) =>
      prev.map((row) =>
        (key === null && (!shownKeys || shownKeys.has(row.key))) ||
        row.key === key
          ? { ...row, selected: on }
          : row,
      ),
    )
  }

  async function saveAll() {
    setSaving(true)
    setError('')
    const saved = []
    const left = []
    for (const row of rows) {
      // A campaign tile nobody edited has nothing to send.
      if (!row.glb && !row.edited) continue
      try {
        saved.push(
          row.glb
            ? await save(row.id, row.glb, row.info)
            : await saveInfo(row.id, row.info),
        )
      } catch (e) {
        left.push({ ...row, error: e.message })
      }
    }
    setSaving(false)
    setRows(left)
    if (saved.length) onSaved(saved)
    if (left.length) {
      setError(
        `${left.length} of ${saved.length + left.length} ${look.plural} could not be saved: ${left
          .map((row) => `${row.info.name} (${row.error})`)
          .join('; ')}`,
      )
    } else {
      close()
    }
  }

  /** Delete stored rows from the campaign, after asking. */
  async function deleteRows(doomed) {
    const count = doomed.length
    const choice = await showDialog(
      `Delete ${count === 1 ? doomed[0].info.name : `${count} ${look.plural}`}? ${
        count === 1 ? 'It leaves' : 'They leave'
      } the library, and the files move to the campaign's deleted/${look.folder} folder.`,
      count === 1
        ? `Delete ${look.title.slice(0, -1)}`
        : `Delete ${look.title}`,
      ['Delete', 'Cancel'],
    )
    if (choice !== 'Delete') return
    setSaving(true)
    setError('')
    const gone = []
    const failed = []
    for (const row of doomed) {
      try {
        await remove(row.id)
        gone.push(row.key)
      } catch (e) {
        failed.push(`${row.info.name} (${e.message})`)
      }
    }
    setSaving(false)
    setRows((prev) => prev.filter((row) => !gone.includes(row.key)))
    if (gone.includes(previewKey)) setPreviewKey(null)
    if (gone.length) onDeleted(gone)
    if (failed.length) setError(`Could not delete ${failed.join('; ')}`)
  }

  const deleteTicked = () => deleteRows(deletable)

  /** A row's delete button: a stored row is deleted, an unsaved one dropped. */
  function deleteRow(row) {
    if (row.stored) {
      deleteRows([row])
      return
    }
    setRows((prev) => prev.filter((r) => r.key !== row.key))
    if (row.key === previewKey) setPreviewKey(null)
  }

  function close() {
    setFilter('')
    setRows([])
    setSkipped(0)
    setError('')
    setPreviewKey(null)
    onClose()
  }

  const previewed = rows.find((row) => row.key === previewKey) ?? null

  return html`
    <${Modal}
      isOpen=${isOpen}
      onClose=${close}
      title=${manage ? `Manage ${look.title}` : `Import ${look.title}`}
      size="full"
    >
      <${VerticalLayout} gap="medium" data-import-tiles>
        <div
          class=${dropClass(theme, over)}
          data-drop-tiles
          onDragOver=${(e) => {
            e.preventDefault()
            setOver(true)
          }}
          onDragLeave=${() => setOver(false)}
          onDrop=${(e) => {
            e.preventDefault()
            setOver(false)
            addFiles(e.dataTransfer?.files ?? [])
          }}
        >
          <${HorizontalLayout} gap="medium" alignItems="center">
            <${Button}
              size="small"
              icon="file-plus"
              disabled=${reading || saving}
              onClick=${() => picker.current?.click()}
              >Choose Files<//
            >
            <${Caption} style=${{ margin: 0 }}>
              ${
                progress ||
                'Drop STL files here. Other files, such as preview pictures, are skipped.'
              }
            <//>
          <//>
          <input
            ref=${picker}
            type="file"
            accept=".stl"
            multiple
            hidden
            data-tile-files
            onChange=${(e) => {
              addFiles(e.target.files ?? [])
              e.target.value = ''
            }}
          />
        </div>

        ${
          skipped > 0 &&
          html`<${Caption} data-skipped style=${{ margin: 0 }}
            >${
              skipped === 1
                ? '1 file skipped (not STL)'
                : `${skipped} files skipped (not STL)`
            }<//
          >`
        }
        ${
          rows.length > 0 &&
          html`
            <${HorizontalLayout} gap="large" alignItems="flex-start">
              <${VerticalLayout} gap="small" style=${{ flex: 1, minWidth: 0 }}>
                ${
                  manage &&
                  html`<${SearchInput}
                    label="Filter"
                    id=${look.filterId}
                    widthScale="full"
                    size="small"
                    placeholder=${look.placeholder}
                    value=${filter}
                    data-manage-filter
                    onInput=${(e) => applyFilter(e.target.value)}
                    onClear=${() => applyFilter('')}
                  />`
                }
                <${Caption} style=${{ margin: 0 }} data-mass-edit-hint>
                  ${
                    selected.length
                      ? `editing ${selected.length} ticked ${selected.length === 1 ? look.noun : look.plural}: a change to ${look.shared} applies to all of them`
                      : `tick rows to change their ${look.shared.replace(/ or owned$/, ' or owned count')} together`
                  }
                <//>
                <div
                  class=${scrollClass(theme)}
                  data-import-scroll
                  data-results-scroll
                >
                  <table class=${tableClass(theme)} data-import-table>
                    <thead>
                      <tr>
                        <th>
                          <${Checkbox}
                            size="small"
                            checked=${
                              shown.length > 0 &&
                              shown.every((row) => row.selected)
                            }
                            aria-label=${`select every ${look.noun}`}
                            onChange=${(e) => select(null, e.target.checked)}
                          />
                        </th>
                        <th>Name</th>
                        <th>Category</th>
                        <th>Set</th>
                        <th>Footprint</th>
                        ${
                          kind === 'tiles'
                            ? html`<th>Tile Color</th>
                                <th>Extra Color</th>`
                            : html`<th>Color</th>`
                        }
                        ${kind === 'props' && html`<th>Scale</th>`}
                        <th>Owned</th>
                        <th>Triangles</th>
                        <th></th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      ${shown.map(
                        (row) =>
                          html`<${ImportRow}
                            key=${row.key}
                            row=${row}
                            previewKey=${previewKey}
                            setPreviewKey=${setPreviewKey}
                            massEdit=${selected.length > 0}
                            editFrom=${editFrom}
                            select=${select}
                            kind=${kind}
                            palette=${palette}
                            onDelete=${deleteRow}
                            busy=${reading || saving}
                          />`,
                      )}
                    </tbody>
                  </table>
                </div>
              <//>
              <${VerticalLayout} gap="small">
                <${TilePreview}
                  geometry=${previewed?.geometry ?? null}
                  color=${
                    previewed
                      ? kind === 'tiles'
                        ? drawnColor(previewed.info, DEFAULT_TILE_COLOR)
                        : (previewed.info.colors[0] ?? DEFAULT_TILE_COLOR)
                      : DEFAULT_TILE_COLOR
                  }
                  background=${theme.colors.background.secondary}
                  label=${previewed ? `preview of ${previewed.info.name}` : ''}
                  tile=${kind === 'tiles' ? (previewed?.info ?? null) : null}
                />
                <${Caption} style=${{ margin: 0 }}
                  >${previewed?.info.sourceName ?? ''}<//
                >
              <//>
            <//>
          `
        }

        <${ErrorPanel} error=${error} />
        <${HorizontalLayout}
          gap="small"
          justifyContent="flex-end"
          style=${MODAL_ACTIONS_STYLE}
        >
          <${Button}
            size="small"
            color="primary"
            icon="save"
            disabled=${!rows.length || reading || saving}
            onClick=${saveAll}
            >Save ${look.title}<//
          >
          <${Button} size="small" onClick=${close} disabled=${saving}>Cancel<//>
          ${
            manage &&
            html`<${Button}
              size="small"
              color="danger"
              icon="trash"
              disabled=${!deletable.length || reading || saving}
              onClick=${deleteTicked}
              data-delete-tiles
              >Delete<//
            >`
          }
        <//>
      <//>
    <//>
  `
}

/** "3,384 of 16,922": a tile's triangles after and before simplifying. */
export function triangleCount(info) {
  const n = (v) => (Number.isFinite(v) ? v.toLocaleString('en-US') : '?')
  if (!Number.isFinite(info.triangles)) return ''
  return `${n(info.triangles)} of ${n(info.sourceTriangles)}`
}

/** One row of the review table. */
function ImportRow({
  row,
  previewKey,
  setPreviewKey,
  massEdit,
  editFrom,
  select,
  kind = 'tiles',
  palette = { colors: [], error: '' },
  onDelete = () => {},
  busy = false,
}) {
  const theme = currentTheme.value
  const { info } = row
  const props = kind === 'props'
  // While rows are ticked, an unticked row is read only (but for its tick
  // box), and the columns each tile has its own value in (name, footprint)
  // are read only in every row.
  const unticked = massEdit && !row.selected
  const ownColumn = massEdit
  const change = (fields) => editFrom(row, fields)
  const notes = [
    row.replaces ? 'replaces' : '',
    row.recognized ? '' : 'check name',
    row.error,
  ].filter(Boolean)
  return html`
    <tr
      data-row=${row.key}
      data-previewed=${row.key === previewKey ? '' : undefined}
      onClick=${(e) => {
        if (!e.target.closest(CONTROLS)) setPreviewKey(row.key)
      }}
    >
      <td>
        <${Checkbox}
          size="small"
          checked=${row.selected}
          aria-label=${`select ${info.name}`}
          onChange=${(e) => select(row.key, e.target.checked)}
        />
      </td>
      <td>
        <${Input}
          size="small"
          widthScale="normal"
          value=${info.name}
          placeholder="name"
          aria-label="name"
          disabled=${ownColumn}
          onChange=${(e) => change({ name: e.target.value })}
        />
      </td>
      <td>
        ${
          props
            ? html`<${Input}
                size="small"
                widthScale="compact"
                value=${info.category}
                placeholder="category"
                aria-label="category"
                disabled=${unticked}
                onChange=${(e) => change({ category: e.target.value.trim() })}
              />`
            : html`<${Select}
                size="small"
                widthScale="compact"
                options=${CATEGORY_OPTIONS}
                value=${info.category}
                disabled=${unticked}
                onChange=${(e) => change({ category: e.target.value })}
              />`
        }
      </td>
      <td>
        <${Input}
          size="small"
          widthScale="compact"
          value=${info.set}
          placeholder="set"
          aria-label="set"
          disabled=${unticked}
          onChange=${(e) => change({ set: e.target.value.trim() })}
        />
      </td>
      <td>
        ${
          props
            ? html`<span class="note" data-footprint>${propSize(info)}</span>`
            : html`<${TileFootprint}
                info=${info}
                disabled=${ownColumn}
                change=${change}
              />`
        }
      </td>
      <td>
        <${ColorField}
          value=${info.colors[0]}
          colors=${palette.colors}
          error=${palette.error}
          disabled=${unticked}
          onChange=${(color, picked) =>
            change((each) => ({
              colors: [color, ...each.colors.slice(1)],
              paletteColors: picked ? [picked] : undefined,
            }))}
        />
      </td>
      ${
        !props &&
        html`<td data-extra-color>
          <${ColorField}
            value=${info.colors[1] ?? DEFAULT_WATER_COLOR}
            colors=${palette.colors}
            error=${palette.error}
            disabled=${unticked}
            label="extra colour"
            onChange=${(color) =>
              change((each) => ({
                colors: [each.colors[0] ?? DEFAULT_TILE_COLOR, color],
              }))}
          />
        </td>`
      }
      ${
        props &&
        html`<td>
          <${Input}
            size="small"
            widthScale="compact"
            type="number"
            min="1"
            max="1000"
            value=${info.scale ?? 100}
            aria-label="scale in percent"
            disabled=${unticked}
            onChange=${(e) => change({ scale: scalePercent(e.target.value) })}
          />
        </td>`
      }
      <td>
        <${Input}
          size="small"
          widthScale="compact"
          type="number"
          min="0"
          value=${info.owned}
          aria-label="owned"
          disabled=${unticked}
          onChange=${(e) => change({ owned: wholeNumber(e.target.value, 0, 9999) })}
        />
      </td>
      <td class="note">${triangleCount(info)}</td>
      <td class="note" data-notes>${notes.join(', ')}</td>
      <td>
        <${Button}
          size="small"
          color="transparent"
          icon="trash"
          disabled=${busy}
          style=${busy ? undefined : { color: theme.colors.primary.background }}
          aria-label=${row.stored ? `delete ${info.name}` : `remove ${info.name} from the import`}
          tooltip=${row.stored ? 'delete' : 'remove from the import'}
          onClick=${() => onDelete(row)}
          data-row-delete
        />
      </td>
    </tr>
  `
}

/** A tile's footprint fields, width × depth in whole squares. */
function TileFootprint({ info, disabled, change }) {
  return html`<${HorizontalLayout} gap="tiny" alignItems="center">
    <${Input}
      size="small"
      widthScale="compact"
      type="number"
      min="1"
      value=${info.width}
      aria-label="width in half-inch squares"
      disabled=${disabled}
      onChange=${(e) => change({ width: wholeNumber(e.target.value, 1, 48) })}
    />
    ×
    <${Input}
      size="small"
      widthScale="compact"
      type="number"
      min="1"
      value=${info.depth}
      aria-label="depth in half-inch squares"
      disabled=${disabled}
      onChange=${(e) => change({ depth: wholeNumber(e.target.value, 1, 48) })}
    />
  <//>`
}

/** Read and simplify one STL file in the browser. */
export async function readStlModel(file) {
  const model = await stlToTile(await file.arrayBuffer())
  const glb = await tileToGlb(model.geometry)
  return { model, glb }
}
