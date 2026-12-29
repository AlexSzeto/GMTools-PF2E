// Renders the open floating panels and closes unpinned ones on an outside click.
import { html } from 'htm/preact'
import { useEffect } from 'preact/hooks'
import { styled } from '../../custom-ui/goober-setup.mjs'
import { FloatingPanel } from '../../custom-ui/overlays/floating-panel.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { panelMenu } from './panel-menu.mjs'
import { useLayoutLocked, useStore } from './store.mjs'
import { panels } from './panel-registry.mjs'
import { workspace } from './workspace-state.mjs'

/** Elements inside this attribute never count as an outside click. */
export const KEEP_PANELS_ATTRIBUTE = 'data-keep-panels'

const PanelTitle = styled('h3')`
  font-size: ${() => currentTheme.value.typography.fontSize.medium};
  margin-bottom: ${() => currentTheme.value.spacing.medium.gap};
`

const Body = styled('div')`
  max-height: 60vh;
  overflow-y: auto;
`

function isInsideKeeper(node) {
  return Boolean(
    node?.closest?.(`[data-floating-panel], [${KEEP_PANELS_ATTRIBUTE}]`),
  )
}

/**
 * @param {{ registry?: object, state?: object }} props
 */
export function FloatingPanelHost({ registry = panels, state = workspace }) {
  const open = useStore(registry.open)

  useEffect(() => {
    const onMouseDown = (event) => {
      if (!isInsideKeeper(event.target)) registry.dismissUnpinned()
    }
    document.addEventListener('mousedown', onMouseDown)
    return () => document.removeEventListener('mousedown', onMouseDown)
  }, [registry])

  const locked = useLayoutLocked(state)
  return html`${open
    .filter((panel) => panel.kind === 'floating')
    .map((panel) => {
      const definition = registry.getDefinition(panel.id)
      if (!definition) return null
      const Content = definition.component
      const close = () => registry.closePanel(panel.instanceId)
      // A locked layout keeps its panels pinned, and they do not close.
      const fixed = locked && panel.pinned
      const actions = fixed
        ? []
        : [
            {
              icon: panel.pinned ? 'pin-off' : 'pin',
              color: panel.pinned ? 'primary' : 'secondary',
              onClick: () => registry.togglePin(panel.instanceId),
            },
          ]
      if (panel.pinned) {
        actions.push({
          icon: 'minus',
          onClick: () => registry.minimizePanel(panel.instanceId),
        })
      }
      return html`
        <${FloatingPanel}
          key=${panel.instanceId}
          isOpen=${true}
          onClose=${close}
          actions=${actions}
          initialPosition=${definition.position ?? 'top-right'}
          width=${definition.width ?? '360px'}
          data-floating-panel=${panel.instanceId}
          data-pinned=${panel.pinned}
          onContextMenu=${(event) => panelMenu(event, fixed ? null : close)}
          style=${panel.minimized ? { display: 'none' } : undefined}
        >
          <${PanelTitle}>${panel.props.title ?? definition.title}<//>
          <${Body}>
            <${Content} ...${panel.props} close=${close} panel=${panel} />
          <//>
        <//>
      `
    })}`
}
