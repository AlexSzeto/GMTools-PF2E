// File browser: the campaign's documents grouped by favorites and type, with
// a filter box. Dragging a document within the list rearranges it: inside
// its type's group it moves, onto another type's group it takes that type
// and goes last, and into Favorites it becomes a favorite there.
import { html } from 'htm/preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { css, styled } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Icon } from '../../custom-ui/layout/icon.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { setDocumentType } from '../documents/document-details.mjs'
import { fetchDocuments, saveDocumentOrder } from './campaign-api.mjs'
import { startDocumentDrag } from './document-drag.mjs'
import { documentDrop, groupDocuments } from './document-types.mjs'
import { dropAreaBorder } from './drop-area.mjs'
import { saveFavorites } from './favorites.mjs'
import { useStore } from './store.mjs'
import { WorkspaceLink } from './workspace-link.mjs'
import { targetId, workspace } from './workspace-state.mjs'
import { SearchInput } from '../search-input.mjs'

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

// The documents list scrolls inside a plain element (a class, not a styled
// component) so a ref reaches its DOM node and can tell when it scrolls. While
// it does, a small right padding keeps the counts off the scrollbar; when it
// fits, nothing is added and the layout stays as it was.
const listScroll = () => css`
  overflow-y: auto;
  flex: 1;
  min-height: 0;
  &[data-scrolls] {
    padding-right: ${currentTheme.value.spacing.small.padding};
  }
`

const List = styled('ul')`
  list-style: none;
`

/**
 * Whether the element in `ref` has more content than fits, so it shows a
 * scrollbar. Measured whenever the element or its content changes size; where
 * `ResizeObserver` is missing, after each render.
 *
 * @param {{ current: HTMLElement | null }} ref
 * @returns {boolean}
 */
function useScrolls(ref) {
  const [scrolls, setScrolls] = useState(false)
  // The element being watched and its observer, replaced when the element is
  // (the list unmounts while the sidebar is collapsed).
  const watched = useRef({ el: null, observer: null })
  useEffect(() => {
    const el = ref.current
    const measure = () =>
      setScrolls(Boolean(el) && el.scrollHeight > el.clientHeight)
    if (watched.current.el !== el) {
      watched.current.observer?.disconnect()
      watched.current = { el, observer: null }
      if (el && typeof ResizeObserver === 'function') {
        const observer = new ResizeObserver(measure)
        observer.observe(el)
        if (el.firstElementChild) observer.observe(el.firstElementChild)
        watched.current.observer = observer
      }
    }
    // A render can change the list (filtering, a document added) without a
    // resize being reported yet, so measure after each one too.
    measure()
  })
  useEffect(() => () => watched.current.observer?.disconnect(), [])
  return scrolls
}

// Document rows sit under their group header: normal weight, secondary
// color, indented past the header's chevron. Every row starts with a slot the
// width of the heart, so favorite and other names line up.
const Entry = styled('button')`
  display: flex;
  align-items: center;
  gap: ${() => currentTheme.value.spacing.small.gap};
  width: 100%;
  text-align: left;
  border: ${(props) =>
    dropAreaBorder(currentTheme.value, Boolean(props['data-drop-over']))};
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
  border: ${(props) =>
    dropAreaBorder(currentTheme.value, Boolean(props['data-drop-over']))};
  border-radius: ${() => currentTheme.value.border.radius.small};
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

// A 1px gap between rows keeps the highlights of adjacent open documents apart.
const GroupList = styled('ul')`
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 1px;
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

/**
 * One collapsible group of documents. `drag` wires rearranging: `start` and
 * `end` a row's drag, `over` where a drag would land (`{ group, path }`,
 * path null over the header), `hover(group, path)` and `drop(group, path)`.
 */
function Group({ group, open, onToggle, openIds, starred, links, drag }) {
  const listId = `files-${group.id.replace(/[^a-z0-9]/gi, '-')}`
  const target = (path) => ({
    onDragOver: (event) => {
      if (!drag.hover(group, path)) return
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
    },
    onDrop: (event) => {
      if (!drag.active()) return
      event.preventDefault()
      drag.drop(group, path)
    },
  })
  const over = (path) =>
    drag.over?.group === group.id && drag.over?.path === path ? '' : undefined
  return html`
    <li>
      <${GroupHeader}
        type="button"
        aria-expanded=${open}
        aria-controls=${listId}
        onClick=${onToggle}
        data-group-header=${group.id}
        data-drop-over=${over(null)}
        ...${target(null)}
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
                  place="sidebar"
                  title=${doc.label}
                  data-open=${isOpen}
                  data-favorite=${favorite ? '' : undefined}
                  data-drop-over=${over(doc.path)}
                  draggable=${true}
                  onDragStart=${(event) => {
                    startDocumentDrag(event, doc)
                    drag.start(doc)
                  }}
                  onDragEnd=${drag.end}
                  ...${target(doc.path)}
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
 * Carries out a drop in the documents list (`documentDrop`): saves the
 * favorites or the order, showing the change at once, or sets the type
 * through the document session (so open copies of it stay current) and
 * reads the list again. A failed save puts the list back and says so.
 *
 * @param {object} state - Workspace state
 * @returns {(doc: object, group: object, before: string|null) => Promise<void>}
 */
function useDocumentRearrange(state) {
  return async (doc, group, before) => {
    const change = documentDrop({
      documents: state.documents.value,
      favorites: state.favorites.value,
      dragged: doc,
      group,
      before,
    })
    if (!change) return
    const fail = (error) =>
      state.notify(`Could not move ${doc.label}: ${error.message}`, {
        level: 'error',
      })
    if (change.favorites) {
      const previous = state.favorites.value
      state.favorites.value = change.favorites
      try {
        await saveFavorites(change.favorites)
      } catch (error) {
        if (state.favorites.value === change.favorites) {
          state.favorites.value = previous
        }
        fail(error)
      }
      return
    }
    if (change.order) {
      const previous = state.documents.value
      const byPath = new Map(previous.map((d) => [d.path, d]))
      state.documents.value = change.order.map((p) => byPath.get(p))
      try {
        state.documents.value = await saveDocumentOrder(change.order)
      } catch (error) {
        state.documents.value = previous
        fail(error)
      }
      return
    }
    try {
      await setDocumentType(state, doc.path, change.type)
      state.documents.value = await fetchDocuments()
    } catch (error) {
      fail(error)
    }
  }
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

  // The document being dragged from this list, and where it would land.
  const dragged = useRef(null)
  const [over, setOver] = useState(null)
  const scrollArea = useRef(null)
  const scrolls = useScrolls(scrollArea)
  const rearrange = useDocumentRearrange(state)
  const drag = {
    over,
    active: () => dragged.current !== null,
    start: (doc) => {
      dragged.current = doc
    },
    end: () => {
      dragged.current = null
      setOver(null)
    },
    hover: (group, path) => {
      if (!dragged.current || path === dragged.current.path) return false
      if (over?.group !== group.id || over?.path !== path) {
        setOver({ group: group.id, path })
      }
      return true
    },
    drop: (group, path) => {
      const doc = dragged.current
      drag.end()
      if (doc) rearrange(doc, group, path)
    },
  }

  return html`
    <${Side} data-collapsed=${folded ? '' : undefined} data-documents-list>
      <${FilterBox} data-filter-box>
        ${
          !folded &&
          html`<div>
            <${SearchInput}
              size="small"
              widthScale="full"
              prefix="search"
              placeholder="filter documents"
              aria-label="Filter documents"
              value=${filter}
              onInput=${(e) => setFilter(e.target.value)}
              onClear=${() => setFilter('')}
            />
          </div>`
        }
        <${Button}
          type="button"
          size="small"
          color="secondary"
          icon=${folded ? 'chevrons-right' : 'chevrons-left'}
          aria-label=${folded ? 'expand the documents list' : 'collapse the documents list'}
          aria-expanded=${!folded}
          tooltip=${folded ? 'expand the documents list' : 'collapse the documents list'}
          data-collapse-documents
          onClick=${fold}
        />
      <//>
      ${
        !folded &&
        html`<div
          ref=${scrollArea}
          class=${listScroll()}
          data-documents-scroll
          data-scrolls=${scrolls ? '' : undefined}
        >
          <${List} aria-label="Documents">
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
                  drag=${drag}
                />`,
            )}
          <//>
        </div>`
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
