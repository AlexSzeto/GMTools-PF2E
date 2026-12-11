// Documents: the formatted document view and the image panel.
import { registerColumnView } from '../workspace/column-views.mjs'
import { DocumentView } from './document-view.mjs'
import { ImagePanel } from './image-panel.mjs'
import { panels } from '../workspace/panel-registry.mjs'

registerColumnView('document', DocumentView)

/**
 * Registers the document panels for a workspace.
 *
 * @param {{ registry?: object }} [deps]
 */
export function documentsFor({ registry = panels } = {}) {
  registry.registerPanel({
    id: 'image',
    title: 'Image',
    kind: 'floating',
    icon: 'image',
    width: '520px',
    position: 'center',
    component: ImagePanel,
  })
}
