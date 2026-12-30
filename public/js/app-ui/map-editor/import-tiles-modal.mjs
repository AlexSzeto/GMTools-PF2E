/**
 * Import Tiles: the GM drops a batch of OpenLOCK STL files; each is read
 * and simplified in the browser (tile-model.mjs), its file name gives the
 * first guesses (tile-names.mjs), and a review table lets the GM correct
 * name, category, set, footprint, colour and owned count, a row at a time
 * or for every selected row at once, before the tiles are saved to the
 * campaign.
 */
import { html } from 'htm/preact'
import { useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Checkbox } from '../../custom-ui/io/checkbox.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import {
  Caption,
  HorizontalLayout,
  VerticalLayout,
} from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { MODAL_ACTIONS_STYLE } from '../modal-actions.mjs'
import { dropAreaBorder } from '../workspace/drop-area.mjs'
import { parseTileFileName, TILE_CATEGORIES } from './tile-names.mjs'
import { stlToTile, tileToGlb } from './tile-model.mjs'
import { TilePreview } from './tile-preview.mjs'
import { saveTile } from './tiles-api.mjs'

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
 * its stored name, colour and owned count.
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
      owned: existing?.owned ?? 1,
      triangles: model.triangles,
      sourceTriangles: model.sourceTriangles,
    },
  }
}

/** Apply `change` to the info of every row `pick` chooses. */
export function editRows(rows, pick, change) {
  return rows.map((row) =>
    pick(row) ? { ...row, info: { ...row.info, ...change } } : row,
  )
}

function tableClass(theme) {
  return css`
    width: 100%;
    border-collapse: collapse;
    font-size: ${theme.typography.fontSize.medium};
    & th {
      text-align: left;
      font-weight: normal;
      color: ${theme.colors.text.secondary};
      padding: 0 ${theme.spacing.tiny.gap};
    }
    & td {
      padding: 2px ${theme.spacing.tiny.gap};
      vertical-align: middle;
    }
    & tr[data-row] {
      cursor: pointer;
    }
    & tr[data-row]:hover {
      background: ${theme.colors.background.hover};
    }
    & tr[data-previewed] {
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
    border: ${dropAreaBorder(theme, over)};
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
 * }} props
 *   `existing` is the campaign's tiles, so a re-import keeps their details.
 *   `readModel` and `save` default to the browser pipeline and the server.
 */
export function ImportTilesModal({
  isOpen,
  onClose,
  existing = [],
  onSaved = () => {},
  readModel = readStlModel,
  save = saveTile,
}) {
  const theme = currentTheme.value
  const [rows, setRows] = useState([])
  const [progress, setProgress] = useState('')
  const [skipped, setSkipped] = useState(0)
  const [over, setOver] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [previewKey, setPreviewKey] = useState(null)
  const picker = useRef(null)

  const reading = Boolean(progress)
  const selected = rows.filter((row) => row.selected)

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
        const row = rowFor(
          file,
          model,
          glb,
          existing.find((t) => t.id === id),
        )
        setRows((prev) => [...prev.filter((r) => r.key !== row.key), row])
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

  function editSelected(change) {
    setRows((prev) => editRows(prev, (row) => row.selected, change))
  }

  function select(key, on) {
    setRows((prev) =>
      prev.map((row) =>
        key === null || row.key === key ? { ...row, selected: on } : row,
      ),
    )
  }

  async function saveAll() {
    setSaving(true)
    setError('')
    const saved = []
    const left = []
    for (const row of rows) {
      try {
        saved.push(await save(row.id, row.glb, row.info))
      } catch (e) {
        left.push({ ...row, error: e.message })
      }
    }
    setSaving(false)
    setRows(left)
    if (saved.length) onSaved(saved)
    if (left.length) {
      setError(
        `${left.length} of ${saved.length + left.length} tiles could not be saved: ${left
          .map((row) => `${row.info.name} (${row.error})`)
          .join('; ')}`,
      )
    } else {
      close()
    }
  }

  function close() {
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
      title="Import Tiles"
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
                <${HorizontalLayout}
                  gap="small"
                  alignItems="center"
                  data-batch-edit
                >
                  <${Caption} style=${{ margin: 0 }}>
                    ${
                      selected.length
                        ? `${selected.length} selected:`
                        : 'Select rows to edit them together.'
                    }
                  <//>
                  <${Select}
                    size="small"
                    widthScale="compact"
                    disabled=${!selected.length}
                    options=${[
                      { label: 'Category', value: '' },
                      ...CATEGORY_OPTIONS,
                    ]}
                    value=""
                    tooltip="set the category of the selected tiles"
                    onChange=${(e) =>
                      e.target.value &&
                      editSelected({ category: e.target.value })}
                  />
                  <${Input}
                    size="small"
                    widthScale="compact"
                    type="color"
                    disabled=${!selected.length}
                    value=${selected[0]?.info.colors[0] ?? DEFAULT_TILE_COLOR}
                    aria-label="colour of the selected tiles"
                    data-batch-color
                    onChange=${(e) => editSelected({ colors: [e.target.value] })}
                  />
                  <${Input}
                    size="small"
                    widthScale="compact"
                    type="number"
                    min="0"
                    placeholder="owned"
                    disabled=${!selected.length}
                    aria-label="owned count of the selected tiles"
                    data-batch-owned
                    onChange=${(e) =>
                      e.target.value !== '' &&
                      editSelected({
                        owned: wholeNumber(e.target.value, 0, 9999),
                      })}
                  />
                <//>
                <table class=${tableClass(theme)} data-import-table>
                  <thead>
                    <tr>
                      <th>
                        <${Checkbox}
                          size="small"
                          checked=${selected.length === rows.length}
                          aria-label="select every tile"
                          onChange=${(e) => select(null, e.target.checked)}
                        />
                      </th>
                      <th>Name</th>
                      <th>Category</th>
                      <th>Set</th>
                      <th>Footprint</th>
                      <th>Colour</th>
                      <th>Owned</th>
                      <th>Triangles</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    ${rows.map(
                      (row) =>
                        html`<${ImportRow}
                          key=${row.key}
                          row=${row}
                          previewKey=${previewKey}
                          setPreviewKey=${setPreviewKey}
                          edit=${edit}
                          select=${select}
                        />`,
                    )}
                  </tbody>
                </table>
              <//>
              <${VerticalLayout} gap="small">
                <${TilePreview}
                  geometry=${previewed?.geometry ?? null}
                  color=${previewed?.info.colors[0] ?? DEFAULT_TILE_COLOR}
                  background=${theme.colors.background.secondary}
                  label=${previewed ? `preview of ${previewed.info.name}` : ''}
                />
                <${Caption} style=${{ margin: 0 }}
                  >${previewed ? `${previewed.info.sourceName}` : ''}<//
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
            color="primary"
            icon="save"
            disabled=${!rows.length || reading || saving}
            onClick=${saveAll}
            >Save Tiles<//
          >
          <${Button} onClick=${close} disabled=${saving}>Cancel<//>
        <//>
      <//>
    <//>
  `
}

/** One row of the review table. */
function ImportRow({ row, previewKey, setPreviewKey, edit, select }) {
  const { info } = row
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
          onChange=${(e) => edit(row.key, { name: e.target.value })}
        />
      </td>
      <td>
        <${Select}
          size="small"
          widthScale="compact"
          options=${CATEGORY_OPTIONS}
          value=${info.category}
          onChange=${(e) => edit(row.key, { category: e.target.value })}
        />
      </td>
      <td>
        <${Input}
          size="small"
          widthScale="compact"
          value=${info.set}
          placeholder="set"
          aria-label="set"
          onChange=${(e) => edit(row.key, { set: e.target.value.trim() })}
        />
      </td>
      <td>
        <${HorizontalLayout} gap="tiny" alignItems="center">
          <${Input}
            size="small"
            widthScale="compact"
            type="number"
            min="1"
            value=${info.width}
            aria-label="width in squares"
            onChange=${(e) =>
              edit(row.key, { width: wholeNumber(e.target.value, 1, 48) })}
          />
          ×
          <${Input}
            size="small"
            widthScale="compact"
            type="number"
            min="1"
            value=${info.depth}
            aria-label="depth in squares"
            onChange=${(e) =>
              edit(row.key, { depth: wholeNumber(e.target.value, 1, 48) })}
          />
        <//>
      </td>
      <td>
        <${Input}
          size="small"
          widthScale="compact"
          type="color"
          value=${info.colors[0]}
          aria-label="colour"
          onChange=${(e) =>
            edit(row.key, {
              colors: [e.target.value, ...info.colors.slice(1)],
            })}
        />
      </td>
      <td>
        <${Input}
          size="small"
          widthScale="compact"
          type="number"
          min="0"
          value=${info.owned}
          aria-label="owned"
          onChange=${(e) =>
            edit(row.key, { owned: wholeNumber(e.target.value, 0, 9999) })}
        />
      </td>
      <td class="note">
        ${info.triangles.toLocaleString('en-US')} of
        ${' '}${info.sourceTriangles.toLocaleString('en-US')}
      </td>
      <td class="note" data-notes>${notes.join(', ')}</td>
    </tr>
  `
}

/** Read and simplify one STL file in the browser. */
export async function readStlModel(file) {
  const model = await stlToTile(await file.arrayBuffer())
  const glb = await tileToGlb(model.geometry)
  return { model, glb }
}
