// File browser: the campaign's documents by label, with a filter box.
import { html } from 'htm/preact'
import { useState } from 'preact/hooks'
import { styled } from '../../custom-ui/goober-setup.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { useStore } from './store.mjs'
import { targetId, workspace } from './workspace-state.mjs'

const Side = styled('aside')`
  grid-area: files;
  display: flex;
  flex-direction: column;
  gap: ${() => currentTheme.value.spacing.medium.gap};
  padding: ${() => currentTheme.value.spacing.medium.padding};
  background: ${() => currentTheme.value.colors.background.secondary};
  border-right: 1px solid ${() => currentTheme.value.colors.border.secondary};
  min-height: 0;
`

const List = styled('ul')`
  list-style: none;
  overflow-y: auto;
  flex: 1;
  min-height: 0;
`

const Entry = styled('button')`
  display: block;
  width: 100%;
  text-align: left;
  border: none;
  cursor: pointer;
  font-family: inherit;
  font-size: ${() => currentTheme.value.typography.fontSize.medium};
  padding: ${() => currentTheme.value.spacing.small.padding}
    ${() => currentTheme.value.spacing.medium.padding};
  border-radius: ${() => currentTheme.value.border.radius.small};
  color: ${() => currentTheme.value.colors.text.primary};
  background: ${(props) =>
    props['data-open']
      ? currentTheme.value.colors.background.tertiary
      : 'transparent'};
  &:hover {
    background: ${() => currentTheme.value.colors.background.hover};
  }
`

/**
 * Keeps the documents whose label or path contains `filter`, ignoring case.
 *
 * @param {{ path: string, label: string }[]} documents
 * @param {string} filter
 */
export function filterDocuments(documents, filter) {
  const needle = filter.trim().toLowerCase()
  if (!needle) return documents
  return documents.filter(
    (doc) =>
      doc.label.toLowerCase().includes(needle) ||
      doc.path.toLowerCase().includes(needle),
  )
}

/**
 * Opens a document in the document column.
 *
 * @param {object} state - Workspace state
 * @param {string} path
 */
export function openDocument(state, path) {
  return state.openColumn(
    { kind: 'document', path },
    { title: state.documentTitle(path) },
  )
}

/**
 * @param {{ state?: object, renderEntry?: Function }} props - `renderEntry(doc,
 *   { isOpen })` lets later features wrap entries (e.g. in workspace links).
 */
export function FileBrowser({ state = workspace, renderEntry }) {
  const documents = useStore(state.documents)
  const columns = useStore(state.columns)
  const [filter, setFilter] = useState('')
  const openIds = new Set(columns.map((column) => column.id))
  const shown = filterDocuments(documents, filter)

  return html`
    <${Side}>
      <${Input}
        size="small"
        widthScale="full"
        prefix="search"
        placeholder="Filter documents"
        value=${filter}
        onInput=${(e) => setFilter(e.target.value)}
      />
      <${List}>
        ${shown.map((doc) => {
          const isOpen = openIds.has(targetId({ kind: 'document', ...doc }))
          return html`
            <li key=${doc.path}>
              ${
                renderEntry
                  ? renderEntry(doc, { isOpen })
                  : html`<${Entry}
                      data-open=${isOpen}
                      title=${doc.path}
                      onClick=${() => openDocument(state, doc.path)}
                      >${doc.label}<//
                    >`
              }
            </li>
          `
        })}
      <//>
      ${
        shown.length === 0 &&
        html`<${Caption}
          >${documents.length ? 'No documents match.' : 'No documents yet.'}<//
        >`
      }
    <//>
  `
}

export { Entry as FileBrowserEntry }
