// File browser: the campaign's documents grouped by favorites and type, with
// a filter box.
import { html } from 'htm/preact'
import { useState } from 'preact/hooks'
import { styled } from '../../custom-ui/goober-setup.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Icon } from '../../custom-ui/layout/icon.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { groupDocuments } from './document-types.mjs'
import { useStore } from './store.mjs'
import { WorkspaceLink } from './workspace-link.mjs'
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

const GroupHeader = styled('button')`
  display: flex;
  align-items: center;
  gap: ${() => currentTheme.value.spacing.small.gap};
  width: 100%;
  border: none;
  background: transparent;
  cursor: pointer;
  font-family: inherit;
  font-size: ${() => currentTheme.value.typography.fontSize.small};
  font-weight: ${() => currentTheme.value.typography.fontWeight.bold};
  color: ${() => currentTheme.value.colors.text.secondary};
  padding: ${() => currentTheme.value.spacing.small.padding} 0;
  margin-top: ${() => currentTheme.value.spacing.small.gap};
  &:hover {
    color: ${() => currentTheme.value.colors.text.primary};
  }
`

const GroupList = styled('ul')`
  list-style: none;
`

/**
 * Keeps the documents whose label, path or an alias contains `filter`,
 * ignoring case.
 *
 * @param {{ path: string, label: string, aliases?: string[] }[]} documents
 * @param {string} filter
 */
export function filterDocuments(documents, filter) {
  const needle = filter.trim().toLowerCase()
  if (!needle) return documents
  return documents.filter(
    (doc) =>
      doc.label.toLowerCase().includes(needle) ||
      doc.path.toLowerCase().includes(needle) ||
      (doc.aliases ?? []).some((alias) => alias.toLowerCase().includes(needle)),
  )
}

/** One collapsible group of documents. */
function Group({ group, open, onToggle, openIds, links }) {
  const listId = `files-${group.id.replace(/[^a-z0-9]/gi, '-')}`
  return html`
    <li>
      <${GroupHeader}
        type="button"
        aria-expanded=${open}
        aria-controls=${listId}
        onClick=${onToggle}
      >
        <${Icon} name=${open ? 'chevron-down' : 'chevron-right'} size="16px" />
        <${Icon} name=${group.icon} size="16px" />
        <span>${group.label}</span>
        <span aria-hidden="true">${group.documents.length}</span>
      <//>
      ${
        open &&
        html`<${GroupList} id=${listId} aria-label=${group.label}>
          ${group.documents.map((doc) => {
            const isOpen = openIds.has(targetId({ kind: 'document', ...doc }))
            return html`
              <li key=${doc.path}>
                <${WorkspaceLink}
                  as=${Entry}
                  links=${links}
                  target=${{ kind: 'document', path: doc.path }}
                  placement="document"
                  title=${doc.label}
                  data-open=${isOpen}
                  >${doc.label}<//
                >
              </li>
            `
          })}
        <//>`
      }
    </li>
  `
}

/**
 * @param {{ state?: object, links?: object }} props - Workspace state and link
 *   model (default to the app's)
 */
export function FileBrowser({ state = workspace, links }) {
  const documents = useStore(state.documents)
  const favorites = useStore(state.favorites)
  const columns = useStore(state.columns)
  const [filter, setFilter] = useState('')
  const [collapsed, setCollapsed] = useState(() => new Set())
  const openIds = new Set(columns.map((column) => column.id))
  const shown = filterDocuments(documents, filter)
  const groups = groupDocuments(shown, favorites)
  const filtering = filter.trim() !== ''
  const toggle = (id) => {
    const next = new Set(collapsed)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setCollapsed(next)
  }

  return html`
    <${Side}>
      <${Input}
        size="small"
        widthScale="full"
        prefix="search"
        placeholder="Filter documents"
        aria-label="Filter documents"
        value=${filter}
        onInput=${(e) => setFilter(e.target.value)}
      />
      <${List} aria-label="Documents">
        ${groups.map(
          (group) =>
            html`<${Group}
              key=${group.id}
              group=${group}
              open=${filtering || !collapsed.has(group.id)}
              onToggle=${() => toggle(group.id)}
              openIds=${openIds}
              links=${links}
            />`,
        )}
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
