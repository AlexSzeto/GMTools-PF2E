// The Images column: the whole campaign image library with one filter line,
// Upload and Generate in the panel menu, a favorite heart on each image
// (favorites first), and a properties modal for the chosen image that saves
// each change as it is made. It is also the template for picking a resource:
// with `onPick`, clicking an image chooses it instead.
import { html } from 'htm/preact'
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { showDialog } from '../../custom-ui/overlays/dialog.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import {
  imageLabelFromName,
  inferImageSubtype,
} from '../../shared/image-subtypes.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { FavoriteButton } from '../workspace/favorite-button.mjs'
import { HeaderActions, PanelMenuButton } from '../workspace/panel-actions.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { useStore } from '../workspace/store.mjs'
import {
  IMAGE_SUBTYPES,
  SUBTYPE_LABELS,
  announceLibraryChange,
  deleteImage,
  fetchImageLibrary,
  filterLibrary,
  imageFavoriteKey,
  imageSrc,
  imageTarget,
  libraryChanges,
  parseTags,
  saveImageDetails,
  uploadImage,
} from './image-library.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { PromptSection } from '../media-prompt.mjs'
import { endImageDrag, startImageDrag } from './image-drag.mjs'
import {
  TooltipContext,
  tooltipHandlers,
} from '../../custom-ui/overlays/tooltip.mjs'
import { SearchInput } from '../search-input.mjs'

/** The side of the square previews in the grid, and of other image thumbs. */
export const IMAGE_THUMB_SIZE = '96px'

/** Action ids the details modal leaves out of its menu (it is the editor). */
const HIDDEN_ACTIONS = new Set(['edit-details'])

/**
 * Asks before an image is deleted; true when Delete is chosen. The details
 * modal's Delete and the list's right-click Delete ask the same.
 *
 * @param {{ path: string, label?: string }} image
 */
export async function confirmImageDelete(image) {
  const choice = await showDialog(
    `Delete ${image.label || image.path}? It leaves the library, and its file moves to the campaign's deleted/images folder.`,
    'Delete Image',
    ['Delete', 'Cancel'],
  )
  return choice === 'Delete'
}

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
    & > img.viewable {
      cursor: pointer;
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

/** The line height of a thumbnail's name, so the heart can sit under it. */
const NAME_LINE = 1.3

function panelClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 100%;
    /* The panel fills its column; only the results scroll, under a still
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
      /* A gap between the rightmost items and the scroll bar. */
      padding: 0 ${theme.spacing.small.padding} 0 0;
      display: grid;
      grid-template-columns: repeat(
        auto-fill,
        minmax(${IMAGE_THUMB_SIZE}, 1fr)
      );
      gap: ${theme.spacing.small.gap};
    }
    & .grid li {
      position: relative;
    }
    /* The name is one line above the image, so the heart sits that far down:
       the button's border and padding, the name's line and the gap. */
    & .grid .favorite {
      position: absolute;
      top: calc(
        2px + 2 * ${theme.spacing.small.padding} + ${NAME_LINE} *
          ${theme.typography.fontSize.small} + ${theme.spacing.tiny.gap}
      );
      right: calc(2px + 2 * ${theme.spacing.small.padding});
    }
    & .grid .pick .name {
      display: block;
      line-height: ${NAME_LINE};
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    & .grid .pick {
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
      overflow-wrap: anywhere;
    }
    & .grid .pick:hover,
    & .grid .pick:focus {
      border-color: ${theme.colors.border.focus};
      outline: none;
    }
    & .grid .pick[aria-pressed='true'] {
      border-color: ${theme.colors.primary.background};
    }
    & .grid img {
      width: 100%;
      aspect-ratio: 1;
      object-fit: cover;
      border-radius: ${theme.border.radius.tiny};
      background: ${theme.colors.background.tertiary};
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
 * The Name, Category and Tags fields of the properties modal. `onCommit(next)`,
 * when given, hears each finished change: a text field losing focus, or a
 * category being picked.
 */
function DetailFields({ idPrefix, draft, setDraft, onCommit }) {
  return html`
    <${Input}
      label="Name"
      id=${`${idPrefix}-label`}
      widthScale="full"
      size="small"
      value=${draft.label}
      onInput=${(e) => setDraft({ ...draft, label: e.target.value })}
      onFocusOut=${() => onCommit?.()}
    />
    <${SubtypeSelect}
      id=${`${idPrefix}-subtype`}
      label="Category"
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
 * An image's properties, in a modal: the Images column's editor, and the
 * step after Keep in Generate Media. There is no Save button: a text field
 * saves when it loses focus, the category when one is picked, and any
 * unsaved change when the modal closes. Delete takes the image out of the
 * library after a confirmation: its file moves to the campaign's
 * `deleted/images/` folder. Clicking the image runs its View Full Size
 * action (`view`), and right-clicking it lists its actions. Key it by path so
 * each image starts fresh.
 *
 * @param {{ image: object, actions?: object[], onSaved?: (entry: object) => void,
 *   onDeleted?: (path: string) => void, onClose: (entry: object) => void }} props
 *   `onClose` hears the image with the details as they stand at closing,
 *   which may still be saving. `onDeleted` hears the deleted image's path;
 *   the host closes the modal, and `onClose` is not called.
 */
export function ImageDetailsModal({
  image,
  actions = [],
  onSaved = () => {},
  onDeleted = () => {},
  onClose,
}) {
  const tip = useContext(TooltipContext)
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
    if (!details.label) return setStatus({ error: 'A name is needed.' })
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

  const [deleting, setDeleting] = useState(false)
  // Clicking the picture runs its View Full Size action.
  const viewAction = actions.find((action) => action.id === 'view')

  const remove = async () => {
    if (!(await confirmImageDelete(image))) return
    setDeleting(true)
    try {
      await deleteImage(image.path)
      onDeleted(image.path)
    } catch (err) {
      setStatus({ error: err.message })
      setDeleting(false)
    }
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
        class=${viewAction ? 'viewable' : undefined}
        ...${tooltipHandlers(
          tip,
          viewAction
            ? 'click to view full size, right-click for image actions'
            : 'right-click for image actions',
        )}
        onClick=${viewAction ? () => viewAction.run() : undefined}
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
        <${ErrorPanel} error=${status?.error} />
      </div>
    </section>
    <div style=${{ marginTop: currentTheme.value.spacing.medium.gap }}>
      <${PromptSection} prompt=${image.prompt} />
    </div>
    <${HorizontalLayout}
      gap="small"
      justifyContent="flex-end"
      style=${{ marginTop: currentTheme.value.spacing.medium.gap }}
    >
      <${Button}
        type="button"
        size="small"
        icon="trash"
        color="danger"
        loading=${deleting}
        onClick=${remove}
        >Delete<//
      >
    <//>
  <//>`
}

/**
 * @param {{ path?: string, onSelect?: (path: string|null) => void,
 *   onPick?: (image: object) => void, onGenerate?: () => void,
 *   links?: object, state?: object, autoFocus?: boolean,
 *   initialFilter?: string }} props
 *   `path` is the image whose properties show first; `onSelect` hears each
 *   change of it. With `onPick` the panel picks a resource: clicking an image
 *   hands it to `onPick` instead of opening its properties. `onGenerate` is
 *   the menu's Generate.
 */
export function ImagesPanel({
  path,
  onSelect = () => {},
  onPick = null,
  onGenerate = () => {},
  links = linkActions,
  state = workspace,
  autoFocus = false,
  initialFilter = '',
}) {
  const tip = useContext(TooltipContext)
  const theme = currentTheme.value
  const [images, setImages] = useState(null)
  const [error, setError] = useState(null)
  // A helper started on selected text filters by it.
  const [text, setText] = useState(initialFilter)
  const [selected, setSelectedState] = useState(path ?? null)
  const favorites = useStore(state.favorites)
  const setSelected = (next) => {
    setSelectedState(next)
    onSelect(next)
  }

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
    () => filterLibrary(images ?? [], { text, favorites }),
    [images, text, favorites],
  )

  const saved = (entry) =>
    setImages((list) =>
      list.map((image) => (image.path === entry.path ? entry : image)),
    )

  // Upload opens the file browser at once. The chosen file is uploaded
  // straight away with a name and category guessed from its file name, then
  // its properties open, as after keeping a generated image.
  const fileInput = useRef(null)
  const [uploading, setUploading] = useState(false)

  const upload = async (file) => {
    if (!file) return
    setUploading(true)
    setError(null)
    try {
      const entry = await uploadImage(file, {
        label: imageLabelFromName(file.name.replace(/\.[^.]+$/, '')),
        subtype: inferImageSubtype(file.name),
      })
      setText('')
      await reload()
      setSelected(entry.path)
      announceLibraryChange()
    } catch (err) {
      setError(err.message)
    } finally {
      setUploading(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  const deleted = (path) => {
    setSelected(null)
    setImages((list) => list.filter((image) => image.path !== path))
    announceLibraryChange()
  }

  // The list's right-click Delete: asked first, as in the details modal.
  const removeImage = async (image) => {
    if (!(await confirmImageDelete(image))) return
    setError(null)
    try {
      await deleteImage(image.path)
      deleted(image.path)
    } catch (err) {
      setError(err.message)
    }
  }

  const actions = current
    ? links
        .getLinkActions(imageTarget(current.path))
        .filter((action) => !HIDDEN_ACTIONS.has(action.id))
    : []

  const menuItems = [
    {
      id: 'upload',
      label: 'Upload',
      icon: 'image-add',
      run: () => fileInput.current?.click(),
    },
    { id: 'generate', label: 'Generate', icon: 'sparkles', run: onGenerate },
  ]

  return html`
    <div class=${panelClass(theme)} data-images-panel>
      <input
        ref=${fileInput}
        type="file"
        accept="image/*"
        hidden
        data-upload-file
        onChange=${(e) => upload(e.target.files?.[0])}
      />
      ${
        !onPick &&
        html`<${HeaderActions} label="Image library actions">
          <${PanelMenuButton}
            label="image library actions"
            items=${menuItems}
            loading=${uploading}
            data-images-menu
          />
        <//>`
      }
      <${SearchInput}
        label="Filter"
        id=${onPick ? 'images-pick-filter' : 'images-panel-filter'}
        widthScale="full"
        size="small"
        placeholder="name, category, path or tag"
        value=${text}
        autoFocus=${autoFocus}
        data-panel-focus
        onInput=${(e) => setText(e.target.value)}
        onClear=${() => setText('')}
      />
      <${ErrorPanel} error=${error} />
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
        html`<ul class="grid" data-results-scroll aria-label="Images">
          ${shown.map(
            (image) =>
              html`<li key=${image.path}>
                <button
                  type="button"
                  class="pick"
                  ...${tooltipHandlers(
                    tip,
                    onPick
                      ? image.path
                      : `${image.path}\nDrag into a document to add it there`,
                  )}
                  aria-pressed=${onPick ? undefined : image.path === selected}
                  draggable=${onPick ? 'false' : 'true'}
                  onDragStart=${(event) =>
                    onPick ? undefined : startImageDrag(event, image)}
                  onDragEnd=${onPick ? undefined : endImageDrag}
                  onClick=${() =>
                    onPick ? onPick(image) : setSelected(image.path)}
                  onContextMenu=${(event) =>
                    imageMenu(event, [
                      ...links.getLinkActions(imageTarget(image.path)),
                      // Not while picking: a pick list is for choosing.
                      ...(onPick
                        ? []
                        : [
                            {
                              id: 'delete',
                              label: 'Delete',
                              icon: 'trash',
                              dividerBefore: true,
                              run: () => removeImage(image),
                            },
                          ]),
                    ])}
                >
                  <span class="name" ...${tooltipHandlers(tip, image.label)}
                    >${image.label}</span
                  >
                  <img
                    src=${imageSrc(image.path)}
                    alt=""
                    loading="lazy"
                    draggable="false"
                  />
                </button>
                <div class="favorite">
                  <${FavoriteButton}
                    state=${state}
                    path=${imageFavoriteKey(image.path)}
                    name=${image.label}
                  />
                </div>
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
          onDeleted=${deleted}
          onClose=${() => setSelected(null)}
        />`
      }
    </div>
  `
}
