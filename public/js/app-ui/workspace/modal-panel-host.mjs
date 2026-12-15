// Renders the open modal panels: one dialog each, over the whole workspace.
import { html } from 'htm/preact'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { panels } from './panel-registry.mjs'
import { useStore } from './store.mjs'

/**
 * @param {{ registry?: object }} props
 */
export function ModalPanelHost({ registry = panels }) {
  const open = useStore(registry.open)
  return html`${open
    .filter((panel) => panel.kind === 'modal')
    .map((panel) => {
      const definition = registry.getDefinition(panel.id)
      if (!definition) return null
      const Content = definition.component
      const close = () => registry.closePanel(panel.instanceId)
      return html`
        <${Modal}
          key=${panel.instanceId}
          isOpen=${true}
          onClose=${close}
          title=${panel.props.title ?? definition.title}
          width=${definition.width}
          size=${definition.size}
        >
          <div data-modal-panel=${panel.id}>
            <${Content} ...${panel.props} close=${close} panel=${panel} />
          </div>
        <//>
      `
    })}`
}
