// The Insert image helper: the campaign image library with a filter and
// subtype chips; choosing one puts a markdown image, or a link to it, at the
// editor's cursor.
import { html } from 'htm/preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { ToggleSwitch } from '../../custom-ui/io/toggle-switch.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { campaignImageSrc } from '../documents/document-renderers.mjs'
import { fetchImageLibrary, filterLibrary } from '../images/image-library.mjs'
import { IMAGE_THUMB_SIZE, SubtypeSelect } from '../images/images-panel.mjs'
import {
  holdEditor,
  insertIntoEditor,
  releaseEditor,
  settleEditor,
} from './editor-targets.mjs'
import { ErrorPanel } from '../error-panel.mjs'

/** Every campaign image with its library details. */
export const fetchImages = fetchImageLibrary

/** "portrait-iga" → "Portrait Iga". */
export function imageTitle(name) {
  return String(name ?? '')
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ')
}

/** An image's text: its library label, or a title from its file name. */
export function imageText(image) {
  return (image.label || imageTitle(image.name)).replace(/[[\]]/g, '')
}

/**
 * The markdown for an image, with each path segment URL-encoded: an inline
 * image, or with `asLink` a link to it.
 */
export function imageMarkdown(image, { asLink = false } = {}) {
  const path = image.path.split('/').map(encodeURIComponent).join('/')
  return `${asLink ? '' : '!'}[${imageText(image)}](${path})`
}

/**
 * Images matching every word of `filter` in their label, title, path or tags,
 * and, when given, `subtype`.
 */
export function filterImages(images, filter, subtype = '') {
  const withTitles = images.map((image) => ({
    ...image,
    label: image.label || imageTitle(image.name),
  }))
  const kept = new Set(
    filterLibrary(withTitles, { text: filter ?? '', subtype }).map(
      (image) => image.path,
    ),
  )
  if (!String(filter ?? '').trim() && !subtype) return images
  return images.filter((image) => kept.has(image.path))
}

function gridClass(theme) {
  return css`
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(${IMAGE_THUMB_SIZE}, 1fr));
    gap: ${theme.spacing.small.gap};
    max-height: 50vh;
    overflow-y: auto;
    & button {
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.tiny.gap};
      width: 100%;
      padding: ${theme.spacing.small.padding};
      border: 1px solid transparent;
      border-radius: ${theme.border.radius.small};
      background: ${theme.colors.background.secondary};
      cursor: pointer;
      font-family: inherit;
      font-size: ${theme.typography.fontSize.small};
      color: ${theme.colors.text.primary};
      text-align: center;
      overflow-wrap: anywhere;
    }
    & button:hover,
    & button:focus {
      border-color: ${theme.colors.border.focus};
      outline: none;
    }
    & img {
      width: 100%;
      aspect-ratio: 1;
      object-fit: cover;
      border-radius: ${theme.border.radius.tiny};
      background: ${theme.colors.background.tertiary};
    }
  `
}

function panelClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
  `
}

/**
 * @param {{ target?: string, close: () => void }} props
 */
export function ImageHelperPanel({ target, close }) {
  const [images, setImages] = useState(null)
  const [error, setError] = useState(null)
  const [filter, setFilter] = useState('')
  const [subtype, setSubtype] = useState('')
  const [asLink, setAsLink] = useState(false)
  const theme = currentTheme.value

  useEffect(() => {
    fetchImages()
      .then(setImages)
      .catch((err) => setError(err.message))
  }, [])

  useEffect(() => {
    if (!target) return
    holdEditor(target, 'image-helper')
    return () => {
      releaseEditor(target, 'image-helper')
      setTimeout(() => settleEditor(target), 0)
    }
  }, [target])

  const shown = useMemo(
    () => filterImages(images ?? [], filter, subtype),
    [images, filter, subtype],
  )

  const choose = (image) => {
    releaseEditor(target, 'image-helper')
    if (!insertIntoEditor(target, imageMarkdown(image, { asLink }))) {
      setError('The editor this helper came from is closed.')
      return
    }
    close()
  }

  return html`
    <div class=${panelClass(theme)}>
      <${Input}
        label="Filter images"
        id="image-helper-filter"
        widthScale="full"
        size="small"
        placeholder="label, path or tag"
        value=${filter}
        autoFocus
        onInput=${(e) => setFilter(e.target.value)}
      />
      <${SubtypeSelect}
        id="image-helper-subtype"
        label="Subtype"
        emptyLabel="All"
        value=${subtype}
        onChange=${setSubtype}
      />
      <${ToggleSwitch}
        id="image-helper-as-link"
        size="small"
        label="Insert as a link"
        checked=${asLink}
        onChange=${(e) => setAsLink(e.target.checked)}
      />
      <${ErrorPanel} error=${error} />
      ${images === null && !error && html`<${Caption}>Loading images…<//>`}
      ${
        images?.length === 0 &&
        html`<${Caption}
          >This campaign has no images yet. Upload them in the Images panel.<//
        >`
      }
      ${
        images?.length > 0 &&
        shown.length === 0 &&
        html`<${Caption}>No image matches.<//>`
      }
      ${
        shown.length > 0 &&
        html`<ul class=${gridClass(theme)} aria-label="Images">
          ${shown.map(
            (image) =>
              html`<li key=${image.path}>
                <button
                  type="button"
                  title=${image.path}
                  onClick=${() => choose(image)}
                >
                  <img
                    src=${campaignImageSrc(image.path)}
                    alt=""
                    loading="lazy"
                  />
                  ${imageText(image)}
                </button>
              </li>`,
          )}
        </ul>`
      }
    </div>
  `
}
