// Image generation: the Image Generation column, its top-menu entry, and what
// happens to an image the GM keeps.
import { html } from 'htm/preact'
import { documentSessionFor } from '../documents/document-session.mjs'
import { hasEditor, insertIntoEditor } from '../helpers/editor-targets.mjs'
import { imageMarkdown } from '../helpers/image-helper-panel.mjs'
import { openImagesColumn } from '../images/index.mjs'
import { registerColumnView } from '../workspace/column-views.mjs'
import { createStore, useStore } from '../workspace/store.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { GenerationPanel } from './generation-panel.mjs'

/** The column's target: one column for all generations. */
export const GENERATION_TARGET = Object.freeze({
  kind: 'image-generation',
  path: 'image-generation',
})

/**
 * The latest request to fill the column's form, `{ prompt, subtype, context }`.
 * A new object each time, so the same prompt twice still fills the form.
 */
export const generationRequest = createStore(null)

/**
 * Opens the Image Generation column beside the documents, or focuses it,
 * filling its form from `request` when one is given.
 *
 * @param {object} state - Workspace state
 * @param {{ prompt?: string, subtype?: string, context?: object }} [request]
 */
export function openGenerationColumn(state, request) {
  if (request) generationRequest.value = { ...request }
  return state.openColumn(GENERATION_TARGET, {
    placement: 'beside',
    title: 'Image Generation',
  })
}

/**
 * Puts a kept image into the document it was generated for: at the cursor
 * when that editor is still open, otherwise as a new last paragraph.
 *
 * @param {object} state - Workspace state
 * @param {object} image - The library entry
 * @param {{ editor?: string, path?: string }|null} context
 * @returns {Promise<'inserted'|'appended'|null>}
 */
export async function placeKeptImage(state, image, context) {
  if (!context) return null
  const markdown = imageMarkdown(image)
  if (context.editor && hasEditor(context.editor)) {
    if (insertIntoEditor(context.editor, markdown)) return 'inserted'
  }
  if (!context.path) return null
  const session = documentSessionFor(state)
  const text = await session.load(context.path)
  const body = (text ?? '').replace(/\s+$/, '')
  session.update(context.path, `${body}${body ? '\n\n' : ''}${markdown}\n`)
  await session.save(context.path)
  return 'appended'
}

/**
 * After Keep: the image shows in the Images column, selected, and goes into
 * the document it was made for, if any.
 */
export async function afterKeep(state, { image, context }) {
  openImagesColumn(state, image.path)
  try {
    const placed = await placeKeptImage(state, image, context)
    const where = context?.path ? state.documentTitle(context.path) : ''
    state.notify(
      placed
        ? `Kept ${image.label || image.path} and added it to ${where}.`
        : `Kept ${image.label || image.path} in the image library.`,
      { level: 'success' },
    )
  } catch (error) {
    state.notify(
      `Kept ${image.label || image.path}, but could not add it to the document: ${error.message}`,
      { level: 'error' },
    )
  }
}

/**
 * Registers the Image Generation column and its menu entry for a workspace.
 *
 * @param {{ state?: object }} [deps]
 */
export function imageGenerationFor({ state = workspace } = {}) {
  function GenerationColumn() {
    const request = useStore(generationRequest)
    return html`<${GenerationPanel}
      request=${request}
      onKept=${(result) => afterKeep(state, result)}
    />`
  }

  registerColumnView('image-generation', GenerationColumn, {
    title: 'Image Generation',
  })
  state.registerMenuEntry({
    id: 'image-generation',
    label: 'Generate image',
    icon: 'sparkles',
    onClick: () => openGenerationColumn(state),
  })
  return { state }
}
