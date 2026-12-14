// Documents: the formatted, editable document view, the image, preview and
// New document panels.
import { html } from 'htm/preact'
import { imagesFor } from '../images/index.mjs'
import { registerColumnView } from '../workspace/column-views.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import { registerShortcut } from '../workspace/shortcuts.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { documentSessionFor } from './document-session.mjs'
import { DocumentView } from './document-view.mjs'
import { ImagePanel } from './image-panel.mjs'
import { NewDocumentPanel } from './new-document-panel.mjs'
import { PreviewPanel, openPreview } from './preview-panel.mjs'

registerColumnView('document', DocumentView)

/**
 * Registers the document panels for a workspace and saves pending edits when
 * the page unloads.
 *
 * @param {{ state?: object, registry?: object, links?: object }} [deps]
 */
export function documentsFor({
  state = workspace,
  registry = panels,
  links = linkActions,
} = {}) {
  registry.registerPanel({
    id: 'image',
    title: 'Image',
    kind: 'floating',
    icon: 'image',
    width: '520px',
    position: 'center',
    component: ImagePanel,
  })
  imagesFor({ state, registry, links })
  registry.registerPanel({
    id: 'preview',
    title: 'Preview',
    kind: 'floating',
    icon: 'eye',
    component: (props) => html`<${PreviewPanel} state=${state} ...${props} />`,
  })
  links.registerLinkAction('document', {
    id: 'preview',
    label: 'Preview',
    icon: 'eye',
    run: (target) => openPreview(registry, state, target.path),
  })
  registry.registerPanel({
    id: 'new-document',
    title: 'New document',
    kind: 'floating',
    icon: 'file-plus',
    menu: true,
    position: 'center',
    component: (props) =>
      html`<${NewDocumentPanel} state=${state} ...${props} />`,
  })
  registerShortcut({
    id: 'edit-snippet',
    keys: 'Double-click',
    description: 'Edit a snippet of the document',
  })
  registerShortcut({
    id: 'finish-snippet',
    keys: 'Escape',
    description: 'Finish editing a snippet (changes are kept)',
  })
  const session = documentSessionFor(state)
  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', () => session.flushAll())
  }
  return session
}
