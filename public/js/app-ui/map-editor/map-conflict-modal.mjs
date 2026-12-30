/**
 * The modal shown when a map save is refused because the map was changed
 * somewhere else (another tab or device): the documents' three choices.
 */
import { html } from 'htm/preact'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { SaveConflictChoices } from '../documents/save-conflict-panel.mjs'

/**
 * @param {{ maps: ReturnType<import('./use-battle-maps.mjs').useBattleMaps> }} props
 */
export function MapConflictModal({ maps }) {
  const name = maps.conflict?.name ?? ''
  return html`<${Modal}
    isOpen=${Boolean(maps.conflict) && maps.conflictOpen}
    onClose=${maps.dismissConflict}
    title=${`${name} Changed Somewhere Else`}
    size="small"
  >
    <${SaveConflictChoices}
      name=${name}
      kind="map"
      onKeep=${maps.keepSaved}
      onOverwrite=${maps.overwrite}
      onCopy=${maps.saveCopy}
      close=${maps.dismissConflict}
    />
  <//>`
}
