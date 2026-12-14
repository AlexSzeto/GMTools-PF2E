// Full-sized preview of one campaign image, titled with its label.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Pill } from '../../custom-ui/io/pill.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import { fetchImageLibrary, imageSrc } from './image-library.mjs'

function layoutClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    height: 100%;
    min-height: 0;
    & .picture {
      flex: 1;
      min-height: 0;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    & .picture img {
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
      border-radius: ${theme.border.radius.medium};
    }
  `
}

/**
 * The picture and its tags. Once the library answers, the panel's title
 * becomes the image's label.
 *
 * @param {{ path: string, panel?: object, registry?: object }} props
 */
export function ImagePreviewPanel({ path, panel, registry = panels }) {
  const [entry, setEntry] = useState(null)
  const theme = currentTheme.value

  useEffect(() => {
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
  return html`
    <div class=${layoutClass(theme)} data-image-preview=${path}>
      ${
        tags.length > 0 &&
        html`<${HorizontalLayout} gap="small" alignItems="center">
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
      <div class="picture">
        <img src=${imageSrc(path)} alt=${entry?.label ?? ''} />
      </div>
    </div>
  `
}

/**
 * Opens the full-sized preview of an image. Without a title it shows
 * "Image" until the image's label is known.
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
