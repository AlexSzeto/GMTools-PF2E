// The image preview modal: one picture at full size, titled with its label.
// It shows campaign images (from documents, links and the Images column) and
// generated images that are not in the library yet.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import { fetchImageLibrary, imageSrc } from './image-library.mjs'

function layoutClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    & .picture {
      display: flex;
      align-items: center;
      justify-content: center;
    }
    & .picture img {
      max-width: 100%;
      max-height: 75vh;
      object-fit: contain;
      border-radius: ${theme.border.radius.medium};
    }
  `
}

/**
 * The picture, with its tags or a caption under it. A campaign image is
 * given by `path`; once the library answers, the title becomes its label. A
 * generated image is given by `src`, with its own `caption`.
 *
 * @param {{ path?: string, src?: string, caption?: string, panel?: object,
 *   registry?: object }} props
 */
export function ImagePreviewPanel({
  path,
  src,
  caption,
  panel,
  registry = panels,
}) {
  const [entry, setEntry] = useState(null)
  const theme = currentTheme.value

  useEffect(() => {
    if (!path) return
    let live = true
    setEntry(null)
    fetchImageLibrary()
      .then((images) => {
        if (live) setEntry(images.find((image) => image.path === path) ?? null)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [path])

  useEffect(() => {
    if (panel && entry?.label && panel.props.title !== entry.label) {
      registry.setPanelTitle(panel.instanceId, entry.label)
    }
  }, [entry, panel?.instanceId])

  const tags = entry?.tags ?? []
  const below = path ? tags.length > 0 && `Tags: ${tags.join(', ')}` : caption
  return html`
    <div class=${layoutClass(theme)} data-image-preview=${path ?? src}>
      <div class="picture">
        <img
          src=${path ? imageSrc(path) : src}
          alt=${entry?.label ?? panel?.props.title ?? ''}
        />
      </div>
      ${below && html`<${Caption}>${below}<//>`}
    </div>
  `
}

/**
 * Opens the preview of a campaign image. Without a title it shows "Image"
 * until the image's label is known.
 *
 * @param {object} registry - Panel registry
 * @param {string} path - Path under `images/`
 * @param {string} [title] - The label, when the caller knows it
 */
export function openImagePreview(registry, path, title) {
  return registry.openPanel(
    'image-preview',
    title ? { path, title } : { path },
    { key: path },
  )
}

/**
 * Opens the preview of an image that is not in the library, such as a
 * generated one.
 *
 * @param {object} registry - Panel registry
 * @param {{ src: string, title: string, caption?: string }} image
 */
export function openImageSourcePreview(registry, { src, title, caption }) {
  return registry.openPanel(
    'image-preview',
    { src, title, ...(caption ? { caption } : {}) },
    { key: src },
  )
}
