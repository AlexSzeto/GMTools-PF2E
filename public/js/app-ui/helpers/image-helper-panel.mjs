// The Insert image helper: the campaign's images with a filter; choosing one
// puts a markdown image at the editor's cursor.
import { html } from 'htm/preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { campaignImageSrc } from '../documents/document-renderers.mjs'
import {
  holdEditor,
  insertIntoEditor,
  releaseEditor,
  settleEditor,
} from './editor-targets.mjs'

/** Every campaign image as `{ path, name }`. */
export async function fetchImages() {
  const res = await fetch('/api/campaign/images')
  if (!res.ok) throw new Error(`Could not list images (${res.status})`)
  return res.json()
}

/** "portrait-iga" → "Portrait Iga". */
export function imageTitle(name) {
  return String(name ?? '')
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ')
}

/** The markdown for an image, with each path segment URL-encoded. */
export function imageMarkdown(image) {
  const path = image.path.split('/').map(encodeURIComponent).join('/')
  return `![${imageTitle(image.name)}](${path})`
}

/** Images whose path or name contains `filter`, ignoring case. */
export function filterImages(images, filter) {
  const needle = String(filter ?? '')
    .trim()
    .toLowerCase()
  if (!needle) return images
  return images.filter(
    (image) =>
      image.path.toLowerCase().includes(needle) ||
      imageTitle(image.name).toLowerCase().includes(needle),
  )
}

function gridClass(theme) {
  return css`
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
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
    width: 420px;
    max-width: 100%;
  `
}

/**
 * @param {{ target?: string, close: () => void }} props
 */
export function ImageHelperPanel({ target, close }) {
  const [images, setImages] = useState(null)
  const [error, setError] = useState(null)
  const [filter, setFilter] = useState('')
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
    () => filterImages(images ?? [], filter),
    [images, filter],
  )

  const choose = (image) => {
    releaseEditor(target, 'image-helper')
    if (!insertIntoEditor(target, imageMarkdown(image))) {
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
        placeholder="portrait"
        value=${filter}
        autoFocus
        onInput=${(e) => setFilter(e.target.value)}
      />
      ${error && html`<${Caption} role="alert">${error}<//>`}
      ${images === null && !error && html`<${Caption}>Loading images…<//>`}
      ${
        images?.length === 0 &&
        html`<${Caption}
          >This campaign has no images yet. Put them in its images folder.<//
        >`
      }
      ${
        images?.length > 0 &&
        shown.length === 0 &&
        html`<${Caption}>No image matches "${filter}".<//>`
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
                  ${imageTitle(image.name)}
                </button>
              </li>`,
          )}
        </ul>`
      }
    </div>
  `
}
