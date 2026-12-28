// The image picker as a modal of its own: the Images panel picking an
// image, as Insert image and the player display's Select image show it.
// Every place that picks an image uses this panel, so there is one picker.
import { html } from 'htm/preact'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { ImagesPanel } from './images-panel.mjs'

/** Width of the image picker, the Insert image and Select image modals'. */
export const IMAGE_PICKER_WIDTH = '640px'

/**
 * @param {{ title?: string, onPick: (image: object) => void,
 *   onClose: () => void, state?: object, onGenerate?: () => void }} props
 */
export function ImagePickerModal({
  title = 'Select Image',
  onPick,
  onClose,
  state = workspace,
  onGenerate,
}) {
  return html`<${Modal}
    isOpen=${true}
    onClose=${onClose}
    title=${title}
    width=${IMAGE_PICKER_WIDTH}
  >
    <div data-image-picker>
      <${ImagesPanel}
        state=${state}
        autoFocus
        onPick=${onPick}
        onGenerate=${onGenerate}
      />
    </div>
  <//>`
}
