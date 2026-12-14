// Images: the full-sized preview, the Images library panel and the actions of
// image links.
import { html } from 'htm/preact'
import { linkActions } from '../workspace/link-actions.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { ImagePreviewPanel, openImagePreview } from './image-preview-panel.mjs'
import { ImagesPanel } from './images-panel.mjs'

/**
 * Registers the image panels, what viewing an image does, and the actions of
 * image links for a workspace.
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
    kind: 'full',
    icon: 'image',
    component: (props) =>
      html`<${ImagePreviewPanel} links=${links} ...${props} />`,
  })

  registry.registerPanel({
    id: 'images',
    title: 'Images',
    kind: 'floating',
    icon: 'image',
    menu: true,
    position: 'center',
    component: (props) => html`<${ImagesPanel} links=${links} ...${props} />`,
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
    run: (target) => registry.openPanel('images', { path: target.path }),
  })

  return { state, registry, links }
}
