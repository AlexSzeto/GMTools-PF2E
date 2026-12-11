// Footer tray: one chip per minimized panel; a click restores it.
import { html } from 'htm/preact'
import { Button } from '../../custom-ui/io/button.mjs'
import { HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { KEEP_PANELS_ATTRIBUTE } from './floating-panel-host.mjs'
import { useStore } from './store.mjs'
import { panels } from './panel-registry.mjs'

/**
 * @param {{ registry?: object }} props
 */
export function PanelTray({ registry = panels }) {
  const open = useStore(registry.open)
  const minimized = open.filter((panel) => panel.minimized)
  if (minimized.length === 0) return null
  return html`
    <${HorizontalLayout}
      gap="small"
      fitContent
      ...${{ [KEEP_PANELS_ATTRIBUTE]: '' }}
    >
      ${minimized.map((panel) => {
        const definition = registry.getDefinition(panel.id)
        return html`
          <${Button}
            key=${panel.instanceId}
            variant="chip"
            size="tiny"
            icon=${definition?.icon}
            onClick=${() => registry.restorePanel(panel.instanceId)}
            >${panel.props.title ?? definition?.title ?? panel.id}<//
          >
        `
      })}
    <//>
  `
}
