// The Images panel: the whole campaign image library with a filter and
// subtype chips, a details form for the chosen image and an upload form.
import { html } from 'htm/preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Pill } from '../../custom-ui/io/pill.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import {
  imageLabelFromName,
  inferImageSubtype,
} from '../../shared/image-subtypes.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import {
  IMAGE_SUBTYPES,
  SUBTYPE_ICONS,
  SUBTYPE_LABELS,
  fetchImageLibrary,
  filterLibrary,
  imageSrc,
  imageTarget,
  parseTags,
  saveImageDetails,
  uploadImage,
} from './image-library.mjs'

/** Action ids the panel leaves out of an image's buttons (it is the editor). */
const HIDDEN_ACTIONS = new Set(['edit-details'])

function panelClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 640px;
    max-width: 100%;
    & .grid {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
      gap: ${theme.spacing.small.gap};
      max-height: 34vh;
      overflow-y: auto;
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
      gap: ${theme.spacing.medium.gap};
      padding-top: ${theme.spacing.medium.padding};
      border-top: 1px solid ${theme.colors.border.secondary};
    }
    & .form > img {
      width: 140px;
      height: 140px;
      object-fit: contain;
      flex: none;
      border-radius: ${theme.border.radius.small};
      background: ${theme.colors.background.tertiary};
    }
    & .fields {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.small.gap};
    }
  `
}

/** "All" plus a chip per subtype; `value` '' is All, or none in a form. */
export function SubtypeChips({ value, onChange, allLabel, label }) {
  return html`<${HorizontalLayout}
    gap="small"
    role="group"
    aria-label=${label}
    style=${{ flexWrap: 'wrap' }}
  >
    <${Button}
      size="small"
      variant="chip"
      color=${value === '' ? 'primary' : 'secondary'}
      aria-pressed=${value === ''}
      onClick=${() => onChange('')}
      >${allLabel}<//
    >
    ${IMAGE_SUBTYPES.map(
      (subtype) =>
        html`<${Button}
          key=${subtype}
          size="small"
          variant="chip"
          icon=${SUBTYPE_ICONS[subtype]}
          color=${value === subtype ? 'primary' : 'secondary'}
          aria-pressed=${value === subtype}
          onClick=${() => onChange(subtype)}
          >${SUBTYPE_LABELS[subtype]}<//
        >`,
    )}
  <//>`
}

function TagPills({ tags }) {
  if (tags.length === 0) return null
  return html`<${HorizontalLayout} gap="small" style=${{ flexWrap: 'wrap' }}>
    ${tags.map(
      (tag) =>
        html`<${Pill}
          key=${tag}
          color="secondary"
          variant="outlined"
          size="small"
          >${tag}<//
        >`,
    )}
  <//>`
}

/** Label, subtype and tags fields shared by the edit and upload forms. */
function DetailFields({ idPrefix, draft, setDraft }) {
  return html`
    <${Input}
      label="Label"
      id=${`${idPrefix}-label`}
      widthScale="full"
      size="small"
      value=${draft.label}
      onInput=${(e) => setDraft({ ...draft, label: e.target.value })}
    />
    <${SubtypeChips}
      label="Subtype"
      allLabel="None"
      value=${draft.subtype}
      onChange=${(subtype) => setDraft({ ...draft, subtype })}
    />
    <${Input}
      label="Tags (comma-separated)"
      id=${`${idPrefix}-tags`}
      widthScale="full"
      size="small"
      placeholder="ally, temple"
      value=${draft.tags}
      onInput=${(e) => setDraft({ ...draft, tags: e.target.value })}
    />
    <${TagPills} tags=${parseTags(draft.tags)} />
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

/** The chosen image's details form; keyed by path so each image starts fresh. */
function ImageDetailsForm({ image, actions, onSaved, onError }) {
  const [draft, setDraft] = useState(() => draftOf(image))
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState(null)

  const save = async () => {
    setSaving(true)
    setNotice(null)
    onError(null)
    try {
      onSaved(await saveImageDetails(image.path, detailsOf(draft)))
      setNotice('Saved.')
    } catch (err) {
      onError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return html`<section
    class="form"
    aria-label="Image details"
    data-image-details=${image.path}
  >
    <img src=${imageSrc(image.path)} alt=${image.label} />
    <div class="fields">
      <${Caption} style=${{ margin: 0 }}>${image.path}<//>
      <${DetailFields}
        idPrefix="images-edit"
        draft=${draft}
        setDraft=${setDraft}
      />
      <${HorizontalLayout} gap="small" style=${{ flexWrap: 'wrap' }}>
        <${Button}
          size="small"
          color="primary"
          icon="check"
          loading=${saving}
          onClick=${save}
          >Save<//
        >
        ${actions.map(
          (action) =>
            html`<${Button}
              key=${action.id}
              size="small"
              icon=${action.icon}
              color="secondary"
              onClick=${() => action.run()}
              >${action.label}<//
            >`,
        )}
      <//>
      ${notice && html`<${Caption} role="status">${notice}<//>`}
    </div>
  </section>`
}

/**
 * @param {{ path?: string, links?: object }} props
 */
export function ImagesPanel({ path, links = linkActions }) {
  const theme = currentTheme.value
  const [images, setImages] = useState(null)
  const [error, setError] = useState(null)
  const [text, setText] = useState('')
  const [subtype, setSubtype] = useState('')
  const [selected, setSelected] = useState(path ?? null)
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

  useEffect(() => {
    reload()
  }, [])

  useEffect(() => {
    if (path) setSelected(path)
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
      <${HorizontalLayout} gap="small" alignItems="end">
        <${Input}
          label="Filter images"
          id="images-panel-filter"
          widthScale="full"
          size="small"
          placeholder="label, path or tag"
          value=${text}
          autoFocus
          onInput=${(e) => setText(e.target.value)}
        />
        <${Button}
          size="small"
          icon="image-add"
          color=${upload ? 'primary' : 'secondary'}
          onClick=${() =>
            upload ? setUpload(null) : setUpload({ file: null, draft: null })}
          >Upload<//
        >
      <//>
      <${SubtypeChips}
        label="Show subtype"
        allLabel="All"
        value=${subtype}
        onChange=${setSubtype}
      />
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
        html`<${ImageDetailsForm}
          key=${current.path}
          image=${current}
          actions=${actions}
          onSaved=${saved}
          onError=${setError}
        />`
      }
    </div>
  `
}
