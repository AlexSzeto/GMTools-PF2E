// The smallest width of a modal in DM Tools: 560px, or the window's width
// less a 16px margin each side when that is smaller.
import { setModalMinWidth } from '../custom-ui/overlays/modal-base.mjs'

export const MODAL_MIN_WIDTH = 'min(560px, calc(100vw - 32px))'

/** Gives every modal and dialog the app's minimum width. */
export function applyModalMinWidth() {
  setModalMinWidth(MODAL_MIN_WIDTH)
}
