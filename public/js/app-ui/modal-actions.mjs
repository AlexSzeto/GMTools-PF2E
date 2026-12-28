// The action row of a modal panel (its last row: Save, Create, Delete…)
// stands apart from the content above it by the same space as sits under
// the modal's title.
import { MODAL_TITLE_MARGIN } from '../custom-ui/overlays/modal-base.mjs'

/** Inline style for a modal panel's action row. */
export const MODAL_ACTIONS_STYLE = Object.freeze({
  marginTop: MODAL_TITLE_MARGIN,
})
