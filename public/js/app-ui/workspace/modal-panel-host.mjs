// Renders the open modal panels: one dialog each, over the whole workspace.
import { html } from 'htm/preact'
import { useEffect, useRef } from 'preact/hooks'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { firstField, focusField } from './panel-focus.mjs'
import { panels } from './panel-registry.mjs'
import { useStore } from './store.mjs'

/** How long a modal waits for a field that its content loads later. */
export const MODAL_FIELD_WAIT_MS = 2000

/**
 * A modal's content, with the keyboard sent to its first field when it opens
 * or is opened again (`panel` is a new object each time). Focus stays put
 * when it is already inside, or when it moved elsewhere meanwhile; a field
 * that appears later (loaded content) gets focus when it does.
 *
 * @param {{ panel: object, children: any }} props
 */
function ModalContent({ panel, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const root = ref.current
    if (!root) return
    const before = document.activeElement
    const settle = () => {
      const active = document.activeElement
      if (root.contains(active)) return true
      if (active && active !== before && active !== document.body) return true
      const field = firstField(root)
      if (!field) return false
      focusField(field)
      return true
    }
    if (settle()) return
    const observer = new MutationObserver(() => {
      if (settle()) observer.disconnect()
    })
    observer.observe(root, { childList: true, subtree: true })
    const timer = setTimeout(() => observer.disconnect(), MODAL_FIELD_WAIT_MS)
    return () => {
      observer.disconnect()
      clearTimeout(timer)
    }
  }, [panel])
  return html`<div data-modal-panel=${panel.id} ref=${ref}>${children}</div>`
}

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
          <${ModalContent} panel=${panel}>
            <${Content} ...${panel.props} close=${close} panel=${panel} />
          <//>
        <//>
      `
    })}`
}
