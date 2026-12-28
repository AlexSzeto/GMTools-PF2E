// File browser: the campaign's documents grouped by favorites and type, with
// a filter box.
import { html } from 'htm/preact'
import { useState } from 'preact/hooks'
import { styled } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Icon } from '../../custom-ui/layout/icon.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { startDocumentDrag } from './document-drag.mjs'
import { groupDocuments } from './document-types.mjs'
import { useStore } from './store.mjs'
import { WorkspaceLink } from './workspace-link.mjs'
import { targetId, workspace } from './workspace-state.mjs'

// 260px wide, or as narrow as its collapse button when collapsed.
const Side = styled('aside')`
  grid-area: files;
  box-sizing: border-box;
  width: 260px;
  &[data-collapsed] {
    width: auto;
  }
  display: flex;
  flex-direction: column;
  gap: ${() => currentTheme.value.spacing.medium.gap};
  padding: ${() => currentTheme.value.spacing.medium.padding};
  background: ${() => currentTheme.value.colors.background.secondary};
  border-right: 1px solid ${() => currentTheme.value.colors.border.secondary};
  min-height: 0;
`

// The filter box keeps its own height: a full-width Input grows along the
// main axis of a flex column, which pushed the list halfway down.
const FilterBox = styled('div')`
  flex: none;
  display: flex;
  align-items: center;
  gap: ${() => currentTheme.value.spacing.small.gap};
  & > :first-child {
    flex: 1;
    min-width: 0;
  }
`

/** Where the collapsed choice is kept, per browser. */
const COLLAPSED_KEY = 'gmtools.documentsCollapsed'

/** Whether the documents list was left collapsed. */
export function readDocumentsCollapsed(storage = globalThis.localStorage) {
  try {
    return storage?.getItem(COLLAPSED_KEY) === 'true'
  } catch {
    return false
  }
}

/** Keeps the documents list's collapsed choice. */
export function writeDocumentsCollapsed(
  storage = globalThis.localStorage,
  collapsed,
) {
  try {
    storage?.setItem(COLLAPSED_KEY, collapsed ? 'true' : 'false')
  } catch {
    // A full or blocked storage only loses the choice.
  }
}

const List = styled('ul')`
  list-style: none;
  overflow-y: auto;
  flex: 1;
  min-height: 0;
`

// Document rows sit under their group header: normal weight, secondary
// color, indented past the header's chevron. Every row starts with a slot the
// width of the heart, so favorite and other names line up.
const Entry = styled('button')`
  display: flex;
  align-items: center;
  gap: ${() => currentTheme.value.spacing.small.gap};
  width: 100%;
  text-align: left;
  border: none;
  cursor: pointer;
  font-family: inherit;
  font-size: ${() => currentTheme.value.typography.fontSize.medium};
  font-weight: ${() => currentTheme.value.typography.fontWeight.normal};
  padding: ${() => currentTheme.value.spacing.small.padding}
    ${() => currentTheme.value.spacing.medium.padding};
  padding-left: 24px;
  border-radius: ${() => currentTheme.value.border.radius.small};
  color: ${(props) =>
    props['data-open']
      ? currentTheme.value.colors.text.primary
      : currentTheme.value.colors.text.secondary};
  background: ${(props) =>
    props['data-open']
      ? currentTheme.value.colors.background.tertiary
      : 'transparent'};
  &:hover {
    color: ${() => currentTheme.value.colors.text.primary};
    background: ${() => currentTheme.value.colors.background.hover};
  }
`

const HeartSlot = styled('span')`
  display: inline-flex;
  flex: none;
  width: 14px;
  justify-content: center;
`

const EntryLabel = styled('span')`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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
  font-size: ${() => currentTheme.value.typography.fontSize.large};
  font-weight: ${() => currentTheme.value.typography.fontWeight.bold};
  color: ${() => currentTheme.value.colors.text.primary};
  padding: ${() => currentTheme.value.spacing.small.padding} 0;
  margin-top: ${() => currentTheme.value.spacing.small.gap};
  &:hover {
    color: ${() => currentTheme.value.colors.text.primary};
  }
`

const Count = styled('span')`
  margin-left: auto;
  font-size: ${() => currentTheme.value.typography.fontSize.small};
  font-weight: ${() => currentTheme.value.typography.fontWeight.normal};
  color: ${() => currentTheme.value.colors.text.secondary};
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
function Group({ group, open, onToggle, openIds, starred, links }) {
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
        <${Count} aria-hidden="true">${group.documents.length}<//>
      <//>
      ${
        open &&
        html`<${GroupList} id=${listId} aria-label=${group.label}>
          ${group.documents.map((doc) => {
            const isOpen = openIds.has(targetId({ kind: 'document', ...doc }))
            const favorite = starred.has(doc.path)
            return html`
              <li key=${doc.path}>
                <${WorkspaceLink}
                  as=${Entry}
                  links=${links}
                  target=${{ kind: 'document', path: doc.path }}
                  placement="beside"
                  title=${doc.label}
                  data-open=${isOpen}
                  data-favorite=${favorite ? '' : undefined}
                  draggable=${true}
                  onDragStart=${(event) => startDocumentDrag(event, doc)}
                >
                  <${HeartSlot} aria-hidden="true" data-heart-slot>
                    ${favorite && html`<${Icon} name="heart" size="14px" />`}
                  <//>
                  <${EntryLabel}>${doc.label}<//>
                <//>
              </li>
            `
          })}
        <//>`
      }
    </li>
  `
}

/**
 * @param {{ state?: object, links?: object, storage?: Storage }} props -
 *   Workspace state and link model (default to the app's); `storage` keeps
 *   the collapsed choice (default `localStorage`)
 */
export function FileBrowser({
  state = workspace,
  links,
  storage = globalThis.localStorage,
}) {
  const [folded, setFolded] = useState(() => readDocumentsCollapsed(storage))
  const fold = () => {
    const next = !folded
    setFolded(next)
    writeDocumentsCollapsed(storage, next)
  }
  const documents = useStore(state.documents)
  const favorites = useStore(state.favorites)
  const columns = useStore(state.columns)
  const [filter, setFilter] = useState('')
  const [collapsed, setCollapsed] = useState(() => new Set())
  const openIds = new Set(columns.map((column) => column.id))
  const shown = filterDocuments(documents, filter)
  const groups = groupDocuments(shown, favorites)
  const starred = new Set(favorites)
  const filtering = filter.trim() !== ''
  const toggle = (id) => {
    const next = new Set(collapsed)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setCollapsed(next)
  }

  return html`
    <${Side} data-collapsed=${folded ? '' : undefined} data-documents-list>
      <${FilterBox} data-filter-box>
        ${
          !folded &&
          html`<div>
            <${Input}
              size="small"
              widthScale="full"
              prefix="search"
              placeholder="Filter documents"
              aria-label="Filter documents"
              value=${filter}
              onInput=${(e) => setFilter(e.target.value)}
            />
          </div>`
        }
        <${Button}
          type="button"
          size="small"
          color="secondary"
          icon=${folded ? 'chevrons-right' : 'chevrons-left'}
          aria-label=${folded ? 'Expand the documents list' : 'Collapse the documents list'}
          aria-expanded=${!folded}
          tooltip=${folded ? 'Expand the documents list' : 'Collapse the documents list'}
          data-collapse-documents
          onClick=${fold}
        />
      <//>
      ${
        !folded &&
        html`<${List} aria-label="Documents">
          ${groups.map(
            (group) =>
              html`<${Group}
                key=${group.id}
                group=${group}
                open=${filtering || !collapsed.has(group.id)}
                onToggle=${() => toggle(group.id)}
                openIds=${openIds}
                starred=${starred}
                links=${links}
              />`,
          )}
        <//>`
      }
      ${
        !folded &&
        shown.length === 0 &&
        html`<${Caption}
          >${documents.length ? 'No documents match.' : 'No documents yet.'}<//
        >`
      }
    <//>
  `
}
