// Columns area: the document column first, resource columns to its right.
import { html } from 'htm/preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { css, styled } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { getColumnView } from './column-views.mjs'
import { linkActions } from './link-actions.mjs'
import { panels } from './panel-registry.mjs'
import { useStore } from './store.mjs'
import { MIN_COLUMN_WIDTH, workspace } from './workspace-state.mjs'

export const FLASH_MS = 900

const Area = styled('main')`
  grid-area: columns;
  display: flex;
  align-items: stretch;
  overflow-x: auto;
  overflow-y: hidden;
  min-width: 0;
  min-height: 0;
  padding: ${() => currentTheme.value.spacing.medium.padding};
`

/** Class for a column frame; a plain element so its ref is the DOM node. */
function frameClass(theme, flashing) {
  return css`
    flex: 0 0 auto;
    display: flex;
    flex-direction: column;
    min-height: 0;
    background: ${theme.colors.background.card};
    border: 2px solid
      ${flashing ? theme.colors.border.highlight : theme.colors.border.secondary};
    border-radius: ${theme.border.radius.medium};
    transition: border-color 0.3s ease;
  `
}

const Header = styled('header')`
  display: flex;
  align-items: center;
  gap: ${() => currentTheme.value.spacing.small.gap};
  padding: ${() => currentTheme.value.spacing.small.padding}
    ${() => currentTheme.value.spacing.medium.padding};
  border-bottom: 1px solid ${() => currentTheme.value.colors.border.secondary};
`

const Title = styled('h2')`
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: ${() => currentTheme.value.typography.fontSize.medium};
`

const Body = styled('div')`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: ${() => currentTheme.value.spacing.large.padding};
`

const Divider = styled('div')`
  flex: 0 0 8px;
  cursor: col-resize;
  align-self: stretch;
  &:hover {
    background: ${() => currentTheme.value.colors.border.focus};
    border-radius: ${() => currentTheme.value.border.radius.small};
  }
`

const Empty = styled('div')`
  margin: auto;
  text-align: center;
`

/** One column: header with title and close button, then its view. */
function Column({ column, state, registry, links }) {
  const ref = useRef(null)
  const [flashing, setFlashing] = useState(false)
  const request = useStore(state.focusRequest)

  useEffect(() => {
    if (!request || request.id !== column.id) return
    ref.current?.scrollIntoView?.({ behavior: 'smooth', inline: 'nearest' })
    setFlashing(true)
    const timer = setTimeout(() => setFlashing(false), FLASH_MS)
    return () => clearTimeout(timer)
  }, [request])

  const View = getColumnView(column.target.kind)
  return html`
    <section
      class=${frameClass(currentTheme.value, flashing)}
      ref=${ref}
      data-column=${column.id}
      data-flash=${flashing}
      style=${{ width: `${column.width}px` }}
    >
      <${Header}>
        <${Title} title=${column.target.path}>${column.title}<//>
        <${Button}
          size="small"
          icon="x"
          color="transparent"
          tooltip="Close"
          onClick=${() => state.closeColumn(column.id)}
        />
      <//>
      <${Body}
        ><${View}
          column=${column}
          state=${state}
          registry=${registry}
          links=${links}
      /><//>
    </section>
  `
}

/** Drag handle that resizes the column to its left. */
function ColumnDivider({ column, state }) {
  function start(event) {
    event.preventDefault()
    const startX = event.clientX
    const startWidth = column.width
    const move = (e) =>
      state.setColumnWidth(column.id, startWidth + e.clientX - startX)
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
  }
  return html`<${Divider}
    role="separator"
    aria-orientation="vertical"
    title=${`Drag to resize (at least ${MIN_COLUMN_WIDTH}px)`}
    onPointerDown=${start}
  />`
}

/**
 * @param {{ state?: object, registry?: object, links?: object }} props -
 *   Workspace state, panel registry and link model (default to the app's);
 *   each column view receives them with its column
 */
export function Columns({
  state = workspace,
  registry = panels,
  links = linkActions,
}) {
  const columns = useStore(state.columns)
  if (columns.length === 0) {
    return html`
      <${Area}>
        <${Empty}>
          <${Caption}>Open a document from the list on the left.<//>
        <//>
      <//>
    `
  }
  return html`
    <${Area}>
      ${columns.map(
        (column) => html`
          <${Column}
            key=${column.id}
            column=${column}
            state=${state}
            registry=${registry}
            links=${links}
          />
          <${ColumnDivider}
            key=${`${column.id}-divider`}
            column=${column}
            state=${state}
          />
        `,
      )}
    <//>
  `
}
