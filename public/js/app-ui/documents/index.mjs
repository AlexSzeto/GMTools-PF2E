// Documents: the formatted, editable document view and the New document
// panel.
import { html } from 'htm/preact'
import { imagesFor } from '../images/index.mjs'
import { soundFor } from '../sound/index.mjs'
import { registerColumnView } from '../workspace/column-views.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import { registerShortcut } from '../workspace/shortcuts.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { documentSessionFor } from './document-session.mjs'
import { DocumentView } from './document-view.mjs'
import { NewDocumentPanel } from './new-document-panel.mjs'
import { SaveConflictPanel } from './save-conflict-panel.mjs'
import { SaveStatus } from './save-status.mjs'
import { HistoryPanel } from './history-panel.mjs'
import { confirmDeleteDocument } from './document-details.mjs'
import {
  DOCUMENT_SEARCH_TARGET,
  DOCUMENT_SEARCH_TITLE,
  DocumentSearchPanel,
  openDocumentSearch,
} from './document-search.mjs'

// The document's own actions live in its actions menu (`DocumentView`), so
// right-clicking the column body shows only Close panel.
registerColumnView('document', DocumentView, { status: SaveStatus })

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
  soundFor({ state, registry, links })
  registerColumnView(
    DOCUMENT_SEARCH_TARGET.kind,
    () => html`<${DocumentSearchPanel} state=${state} links=${links} />`,
    { title: DOCUMENT_SEARCH_TITLE },
  )
  // Delete, from the documents sidebar only: links inside documents share
  // this menu, and there it would be one slip away from following the link.
  links.registerLinkAction('document', {
    id: 'delete',
    label: 'Delete',
    icon: 'trash',
    dividerBefore: true,
    when: (_target, { place }) => place === 'sidebar',
    run: (target) =>
      confirmDeleteDocument(state, target.path).catch((error) =>
        state.notify(`Could not delete it: ${error.message}`, {
          level: 'error',
        }),
      ),
  })
  state.registerMenuEntry({
    id: 'document-search',
    label: DOCUMENT_SEARCH_TITLE,
    icon: 'search',
    onClick: () => openDocumentSearch(state),
  })
  registry.registerPanel({
    id: 'new-document',
    title: 'New Document',
    kind: 'modal',
    width: '400px',
    icon: 'file-plus',
    menu: true,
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
    title: 'Changed Somewhere Else',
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
      { path, title: `${state.documentTitle(path)} Changed Somewhere Else` },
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
