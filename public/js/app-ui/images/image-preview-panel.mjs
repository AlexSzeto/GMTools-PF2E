// Full-sized preview of one campaign image, with its details and actions.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Pill } from '../../custom-ui/io/pill.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import {
  SUBTYPE_LABELS,
  fetchImageLibrary,
  imageSrc,
  imageTarget,
} from './image-library.mjs'

/** Action ids the preview leaves out of its buttons (it is the full view). */
const HIDDEN_ACTIONS = new Set(['view'])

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
 * @param {{ path: string, links?: object }} props
 */
export function ImagePreviewPanel({ path, links = linkActions }) {
  const [entry, setEntry] = useState(null)
  const theme = currentTheme.value
  const target = imageTarget(path)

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

  const actions = links
    .getLinkActions(target)
    .filter((action) => !HIDDEN_ACTIONS.has(action.id))

  return html`
    <div class=${layoutClass(theme)} data-image-preview=${path}>
      <${HorizontalLayout} gap="small" alignItems="center">
        ${
          entry?.subtype &&
          html`<${Pill} color="primary" size="small"
            >${SUBTYPE_LABELS[entry.subtype] ?? entry.subtype}<//
          >`
        }
        ${(entry?.tags ?? []).map(
          (tag) =>
            html`<${Pill}
              key=${tag}
              color="secondary"
              variant="outlined"
              size="small"
              >${tag}<//
            >`,
        )}
        <${Caption} style=${{ margin: 0 }}>${path}<//>
      <//>
      <div class="picture">
        <img src=${imageSrc(path)} alt=${entry?.label ?? path} />
      </div>
      ${
        actions.length > 0 &&
        html`<${HorizontalLayout} gap="small" aria-label="Image actions">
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
        <//>`
      }
    </div>
  `
}

/**
 * Opens the full-sized preview of an image.
 *
 * @param {object} registry - Panel registry
 * @param {string} path - Path under `images/`
 * @param {string} [title]
 */
export function openImagePreview(registry, path, title) {
  return registry.openPanel(
    'image-preview',
    { path, title: title || path.split('/').pop() },
    { key: path },
  )
}
