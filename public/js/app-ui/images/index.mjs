// Images: the image preview modal, the Images column and the actions of
// image links.
import { html } from 'htm/preact'
import { registerColumnView } from '../workspace/column-views.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import { createStore, useStore } from '../workspace/store.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { ImagePreviewPanel, openImagePreview } from './image-preview-panel.mjs'
import { ImagesPanel } from './images-panel.mjs'

/** The Images column's target: there is one library, so one column. */
export const IMAGES_TARGET = Object.freeze({ kind: 'images', path: 'images' })

/** The image the Images column shows, so other features can point it at one. */
export const imageSelection = createStore(null)

/**
 * Opens the Images column beside the documents, or focuses it, showing `path`
 * when one is given.
 *
 * @param {object} state - Workspace state
 * @param {string} [path] - Path under `images/`
 */
export function openImagesColumn(state, path) {
  if (path) imageSelection.value = path
  return state.openColumn(IMAGES_TARGET, {
    placement: 'beside',
    title: 'Images',
  })
}

function ImagesColumn({ links }) {
  const path = useStore(imageSelection)
  return html`<${ImagesPanel}
    path=${path}
    links=${links}
    onSelect=${(next) => {
      imageSelection.value = next
    }}
  />`
}

/**
 * Registers the image preview modal, the Images column with its menu entry, what
 * viewing an image does, and the actions of image links for a workspace.
 *
 * @param {{ state?: object, registry?: object, links?: object }} [deps]
 */
export function imagesFor({
  state = workspace,
  registry = panels,
  links = linkActions,
} = {}) {
  registry.registerPanel({
    id: 'image-preview',
    title: 'Image',
    kind: 'modal',
    size: 'large',
    icon: 'image',
    component: (props) =>
      html`<${ImagePreviewPanel} registry=${registry} ...${props} />`,
  })

  registerColumnView('images', ImagesColumn, { title: 'Images' })
  state.registerMenuEntry({
    id: 'images',
    label: 'Images',
    icon: 'image',
    onClick: () => openImagesColumn(state),
  })

  links.registerViewer('image', (target, { title }) =>
    openImagePreview(registry, target.path, title),
  )

  links.registerLinkAction('image', {
    id: 'view',
    label: 'View full size',
    icon: 'image',
    run: (target) => openImagePreview(registry, target.path),
  })

  links.registerLinkAction('image', {
    id: 'edit-details',
    label: 'Edit details',
    icon: 'edit',
    run: (target) => {
      // From the preview: close it so the column shows.
      for (const panel of registry.open.value) {
        if (panel.id === 'image-preview') registry.closePanel(panel.instanceId)
      }
      openImagesColumn(state, target.path)
    },
  })

  return { state, registry, links }
}
