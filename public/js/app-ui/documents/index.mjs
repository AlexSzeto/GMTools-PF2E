// Documents: the formatted, editable document view, the preview and New
// document panels.
import { html } from 'htm/preact'
import { imagesFor } from '../images/index.mjs'
import { registerColumnView } from '../workspace/column-views.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import { registerShortcut } from '../workspace/shortcuts.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { documentSessionFor } from './document-session.mjs'
import { DocumentView } from './document-view.mjs'
import { NewDocumentPanel } from './new-document-panel.mjs'
import { PreviewPanel, openPreview } from './preview-panel.mjs'
import { SaveConflictPanel } from './save-conflict-panel.mjs'
import { SaveStatus } from './save-status.mjs'
import { HistoryPanel } from './history-panel.mjs'

registerColumnView('document', DocumentView, {
  status: SaveStatus,
  menu: (column, { registry }) => [
    {
      id: 'document-history',
      label: 'History…',
      icon: 'time',
      run: () => openHistory(registry, column),
    },
  ],
})

/** Opens the History modal of the document a column shows. */
function openHistory(registry, column) {
  return registry.openPanel(
    'document-history',
    { path: column.target.path, title: `History of ${column.title}` },
    { key: column.target.path },
  )
}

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
  registry.registerPanel({
    id: 'document-history',
    title: 'History',
    kind: 'modal',
    icon: 'time',
    width: '640px',
    component: (props) => html`<${HistoryPanel} state=${state} ...${props} />`,
  })
  registry.registerPanel({
    id: 'save-conflict',
    title: 'Changed somewhere else',
    kind: 'modal',
    icon: 'save',
    width: '520px',
    component: (props) =>
      html`<${SaveConflictPanel}
        state=${state}
        session=${session}
        ...${props}
      />`,
  })
  // A refused save asks the GM what to keep; editing on while the question is
  // unanswered (the modal was closed) asks again.
  session.onConflict((path) =>
    registry.openPanel(
      'save-conflict',
      { path, title: `${state.documentTitle(path)} changed somewhere else` },
      { key: path },
    ),
  )
  if (typeof window !== 'undefined') {
    // Pending edits are sent as the page goes; while anything is not saved
    // yet, the browser asks before closing the tab.
    window.addEventListener('beforeunload', (event) => {
      const unsaved = session.hasUnsaved()
      session.flushAll({ keepalive: true })
      if (unsaved) {
        event.preventDefault()
        event.returnValue = ''
      }
    })
  }
  return session
}
