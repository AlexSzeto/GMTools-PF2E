// Generate Media: the Generate Media column and what happens to a kept
// image or track.
import { html } from 'htm/preact'
import { documentSessionFor } from '../documents/document-session.mjs'
import { hasEditor, insertIntoEditor } from '../helpers/editor-targets.mjs'
import { audioMarkdown, imageMarkdown } from '../media-markdown.mjs'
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
 * Opens the Generate Media panel floating over the columns, or focuses it
 * where it is, filling its form from `request` when one is given.
 *
 * @param {object} state - Workspace state
 * @param {{ prompt?: string, subtype?: string, context?: object }} [request]
 */
export function openGenerationColumn(state, request) {
  if (request) generationRequest.value = { ...request }
  return state.openFloating(GENERATION_TARGET, {
    title: 'Generate Media',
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
export function placeKeptImage(state, image, context) {
  return placeMarkdown(state, imageMarkdown(image), context)
}

async function placeMarkdown(state, markdown, context) {
  if (!context) return null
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
 * After Keep, once the details modal closes: the image (or track, as an
 * audio link) goes into the document it was made for, if any. (The Images column already shows it, if
 * its filter allows.)
 */
export async function afterKeep(state, { image, track, context }) {
  // A kept track goes in as an audio link when a helper asked for it; with
  // no document it only joins the library, as before.
  if (track) {
    if (!context) return
    try {
      const placed = await placeMarkdown(state, audioMarkdown(track), context)
      if (placed) {
        state.notify(
          `Kept ${track.label || track.path} and added it to ${state.documentTitle(context.path)}.`,
          { level: 'success' },
        )
      }
    } catch (error) {
      state.notify(
        `Kept ${track.label || track.path}, but could not add it to the document: ${error.message}`,
        { level: 'error' },
      )
    }
    return
  }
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
 * Registers the Generate Media column for a workspace. It opens from the
 * Images and Sound panels' menus and the Generate image helper, not the top
 * menu.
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
    title: 'Generate Media',
  })
  return { state }
}
