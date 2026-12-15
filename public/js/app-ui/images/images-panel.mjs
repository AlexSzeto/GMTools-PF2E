// The Images column: the whole campaign image library with a filter and a
// subtype dropdown, an upload form, and a details modal for the chosen image
// that saves each change as it is made.
import { html } from 'htm/preact'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import {
  imageLabelFromName,
  inferImageSubtype,
} from '../../shared/image-subtypes.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { PanelActions } from '../workspace/panel-actions.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { useStore } from '../workspace/store.mjs'
import {
  IMAGE_SUBTYPES,
  SUBTYPE_LABELS,
  fetchImageLibrary,
  filterLibrary,
  imageSrc,
  imageTarget,
  libraryChanges,
  parseTags,
  saveImageDetails,
  uploadImage,
} from './image-library.mjs'

/** The side of the square previews in the grid, and of other image thumbs. */
export const IMAGE_THUMB_SIZE = '96px'

/** Action ids the details modal leaves out of its menu (it is the editor). */
const HIDDEN_ACTIONS = new Set(['edit-details'])

/**
 * Shows an image's actions in the context menu at the pointer.
 *
 * @param {MouseEvent} event
 * @param {object[]} items - From `links.getLinkActions`
 */
function imageMenu(event, items) {
  event.preventDefault()
  event.stopPropagation()
  showContextMenu({ x: event.clientX, y: event.clientY, items })
}

function detailsClass(theme) {
  return css`
    display: flex;
    flex-wrap: wrap;
    gap: ${theme.spacing.medium.gap};
    /* Cropped to a square, like the library's grid. */
    & > img {
      width: 180px;
      height: 180px;
      object-fit: cover;
      flex: none;
      border-radius: ${theme.border.radius.small};
      background: ${theme.colors.background.tertiary};
    }
    & .fields {
      flex: 1;
      min-width: 220px;
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.small.gap};
    }
  `
}

function panelClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 100%;
    & .grid {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      grid-template-columns: repeat(
        auto-fill,
        minmax(${IMAGE_THUMB_SIZE}, 1fr)
      );
      gap: ${theme.spacing.small.gap};
    }
    & .grid button {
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
      text-align: center;
      overflow-wrap: anywhere;
    }
    & .grid button:hover,
    & .grid button:focus {
      border-color: ${theme.colors.border.focus};
      outline: none;
    }
    & .grid button[aria-pressed='true'] {
      border-color: ${theme.colors.primary.background};
    }
    & .grid img {
      width: 100%;
      aspect-ratio: 1;
      object-fit: cover;
      border-radius: ${theme.border.radius.tiny};
      background: ${theme.colors.background.tertiary};
    }
    & .form {
      display: flex;
      flex-wrap: wrap;
      gap: ${theme.spacing.medium.gap};
      padding-top: ${theme.spacing.medium.padding};
      border-top: 1px solid ${theme.colors.border.secondary};
    }
    & .fields {
      flex: 1;
      min-width: 220px;
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.small.gap};
    }
  `
}

/**
 * A dropdown of the image subtypes. `value` '' is the first option: "All" in a
 * filter, "None" in a form.
 */
export function SubtypeSelect({
  id,
  label,
  value,
  onChange,
  emptyLabel,
  widthScale = 'normal',
}) {
  return html`<${Select}
    label=${label}
    id=${id}
    size="small"
    widthScale=${widthScale}
    options=${[
      { label: emptyLabel, value: '' },
      ...IMAGE_SUBTYPES.map((subtype) => ({
        label: SUBTYPE_LABELS[subtype],
        value: subtype,
      })),
    ]}
    value=${value}
    onChange=${(e) => onChange(e.target.value)}
  />`
}

/**
 * Label, subtype and tags fields shared by the details modal and the upload
 * form. `onCommit(next)`, when given, hears each finished change: a text
 * field losing focus, or a subtype being picked.
 */
function DetailFields({ idPrefix, draft, setDraft, onCommit }) {
  return html`
    <${Input}
      label="Label"
      id=${`${idPrefix}-label`}
      widthScale="full"
      size="small"
      value=${draft.label}
      onInput=${(e) => setDraft({ ...draft, label: e.target.value })}
      onFocusOut=${() => onCommit?.()}
    />
    <${SubtypeSelect}
      id=${`${idPrefix}-subtype`}
      label="Subtype"
      emptyLabel="None"
      widthScale="full"
      value=${draft.subtype}
      onChange=${(subtype) => {
        const next = { ...draft, subtype }
        setDraft(next)
        onCommit?.(next)
      }}
    />
    <${Input}
      label="Tags (comma-separated)"
      id=${`${idPrefix}-tags`}
      widthScale="full"
      size="small"
      placeholder="ally, temple"
      value=${draft.tags}
      onInput=${(e) => setDraft({ ...draft, tags: e.target.value })}
      onFocusOut=${() => onCommit?.()}
    />
  `
}

function draftOf(image) {
  return {
    label: image?.label ?? '',
    subtype: image?.subtype ?? '',
    tags: (image?.tags ?? []).join(', '),
  }
}

function detailsOf(draft) {
  return {
    label: draft.label.trim(),
    subtype: draft.subtype,
    tags: parseTags(draft.tags),
  }
}

/** Whether two sets of details are the same. */
function sameDetails(a, b) {
  return (
    a.label === b.label &&
    a.subtype === b.subtype &&
    a.tags.join(',') === b.tags.join(',')
  )
}

/**
 * An image's details, in a modal: the Images column's editor, and the step
 * after Keep in the Image Generation column. There is no Save button: a text
 * field saves when it loses focus, the subtype when one is picked, and any
 * unsaved change when the modal closes. Right-clicking the image lists its
 * actions. Key it by path so each image starts fresh.
 *
 * @param {{ image: object, actions?: object[], onSaved?: (entry: object) => void,
 *   onClose: (entry: object) => void }} props
 *   `onClose` hears the image with the details as they stand at closing,
 *   which may still be saving.
 */
export function ImageDetailsModal({
  image,
  actions = [],
  onSaved = () => {},
  onClose,
}) {
  const [draft, setDraftState] = useState(() => draftOf(image))
  const [status, setStatus] = useState(null)
  const saved = useRef(detailsOf(draftOf(image)))
  // The newest typing, read when a field loses focus or the modal closes,
  // so a save never sees an older render's draft.
  const latest = useRef(draft)
  const setDraft = (next) => {
    latest.current = next
    setDraftState(next)
  }

  const commit = async (next = latest.current) => {
    const details = detailsOf(next)
    if (!details.label) return setStatus({ error: 'A label is needed.' })
    if (sameDetails(details, saved.current)) return
    saved.current = details
    setStatus({ text: 'Saving…' })
    try {
      onSaved(await saveImageDetails(image.path, details))
      setStatus({ text: 'Saved.' })
    } catch (err) {
      saved.current = null
      setStatus({ error: err.message })
    }
  }

  const close = () => {
    commit()
    const details = detailsOf(latest.current)
    onClose(details.label ? { ...image, ...details } : image)
  }

  return html`<${Modal}
    isOpen=${true}
    onClose=${close}
    title=${image.label || image.path}
    size="large"
  >
    <section
      class=${detailsClass(currentTheme.value)}
      aria-label="Image details"
      data-image-details=${image.path}
    >
      <img
        src=${imageSrc(image.path)}
        alt=${image.label}
        title="Right-click for image actions"
        onContextMenu=${(event) => imageMenu(event, actions)}
      />
      <div class="fields">
        <${DetailFields}
          idPrefix="images-edit"
          draft=${draft}
          setDraft=${setDraft}
          onCommit=${commit}
        />
        ${status?.text && html`<${Caption} role="status">${status.text}<//>`}
        ${status?.error && html`<${Caption} role="alert">${status.error}<//>`}
      </div>
    </section>
  <//>`
}

/**
 * @param {{ path?: string, onSelect?: (path: string) => void, links?: object }} props
 *   `path` is the image to show first; `onSelect` hears each image chosen
 */
export function ImagesPanel({
  path,
  onSelect = () => {},
  links = linkActions,
}) {
  const theme = currentTheme.value
  const [images, setImages] = useState(null)
  const [error, setError] = useState(null)
  const [text, setText] = useState('')
  const [subtype, setSubtype] = useState('')
  const [selected, setSelectedState] = useState(path ?? null)
  const setSelected = (next) => {
    setSelectedState(next)
    onSelect(next)
  }
  const [upload, setUpload] = useState(null)

  const reload = () =>
    fetchImageLibrary()
      .then((list) => {
        setImages(list)
        return list
      })
      .catch((err) => {
        setError(err.message)
        return null
      })

  // Load at first, and again when an image arrives from elsewhere, such as
  // a kept generation.
  const changes = useStore(libraryChanges)
  useEffect(() => {
    reload()
  }, [changes])

  useEffect(() => {
    if (path) setSelectedState(path)
  }, [path])

  const current = images?.find((image) => image.path === selected) ?? null

  const shown = useMemo(
    () => filterLibrary(images ?? [], { text, subtype }),
    [images, text, subtype],
  )

  const saved = (entry) =>
    setImages((list) =>
      list.map((image) => (image.path === entry.path ? entry : image)),
    )

  const chooseFile = (file) => {
    if (!file) return setUpload(null)
    setUpload({
      file,
      draft: {
        label: imageLabelFromName(file.name.replace(/\.[^.]+$/, '')),
        subtype: inferImageSubtype(file.name),
        tags: '',
      },
      sending: false,
    })
  }

  const send = async () => {
    setUpload({ ...upload, sending: true })
    setError(null)
    try {
      const entry = await uploadImage(upload.file, detailsOf(upload.draft))
      setUpload(null)
      setText('')
      setSubtype('')
      await reload()
      setSelected(entry.path)
    } catch (err) {
      setError(err.message)
      setUpload((u) => (u ? { ...u, sending: false } : u))
    }
  }

  const actions = current
    ? links
        .getLinkActions(imageTarget(current.path))
        .filter((action) => !HIDDEN_ACTIONS.has(action.id))
    : []

  return html`
    <div class=${panelClass(theme)} data-images-panel>
      <${PanelActions} label="Image library actions">
        <${Button}
          size="small"
          icon="image-add"
          color=${upload ? 'primary' : 'secondary'}
          onClick=${() =>
            upload ? setUpload(null) : setUpload({ file: null, draft: null })}
          >Upload<//
        >
      <//>
      <${HorizontalLayout} gap="small" alignItems="end">
        <${Input}
          label="Filter images"
          id="images-panel-filter"
          widthScale="full"
          size="small"
          placeholder="label, path or tag"
          value=${text}
          onInput=${(e) => setText(e.target.value)}
        />
        <${SubtypeSelect}
          id="images-panel-subtype"
          label="Subtype"
          emptyLabel="All"
          value=${subtype}
          onChange=${setSubtype}
        />
      <//>
      ${error && html`<${Caption} role="alert">${error}<//>`}
      ${
        upload &&
        html`<section class="form" aria-label="Upload an image">
          <div class="fields">
            <label>
              <${Caption} style=${{ margin: 0 }}>Image file<//>
              <input
                type="file"
                accept="image/*"
                data-upload-file
                onChange=${(e) => chooseFile(e.target.files?.[0])}
              />
            </label>
            ${
              upload.file &&
              html`
                <${DetailFields}
                  idPrefix="images-upload"
                  draft=${upload.draft}
                  setDraft=${(next) => setUpload({ ...upload, draft: next })}
                />
                <${HorizontalLayout} gap="small">
                  <${Button}
                    size="small"
                    color="primary"
                    icon="image-add"
                    loading=${upload.sending}
                    onClick=${send}
                    >Upload ${upload.file.name}<//
                  >
                <//>
              `
            }
          </div>
        </section>`
      }
      ${images === null && !error && html`<${Caption}>Loading images…<//>`}
      ${
        images?.length === 0 &&
        html`<${Caption}>This campaign has no images yet. Upload one.<//>`
      }
      ${
        images?.length > 0 &&
        shown.length === 0 &&
        html`<${Caption}>No image matches.<//>`
      }
      ${
        shown.length > 0 &&
        html`<ul class="grid" aria-label="Images">
          ${shown.map(
            (image) =>
              html`<li key=${image.path}>
                <button
                  type="button"
                  title=${image.path}
                  aria-pressed=${image.path === selected}
                  onClick=${() => setSelected(image.path)}
                  onContextMenu=${(event) =>
                    imageMenu(
                      event,
                      links.getLinkActions(imageTarget(image.path)),
                    )}
                >
                  <img src=${imageSrc(image.path)} alt="" loading="lazy" />
                  ${image.label}
                </button>
              </li>`,
          )}
        </ul>`
      }
      ${
        current &&
        html`<${ImageDetailsModal}
          key=${current.path}
          image=${current}
          actions=${actions}
          onSaved=${saved}
          onClose=${() => setSelected(null)}
        />`
      }
    </div>
  `
}
