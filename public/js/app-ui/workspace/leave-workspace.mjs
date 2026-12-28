// Switching campaign or session loads the page again. Before it does, the
// open documents and the open layout are saved, and the layout stops
// saving, so nothing from the old campaign or session is written into the
// new one as the page unloads.
import { documentSessionFor } from '../documents/document-session.mjs'
import { sessionStore } from './session-store.mjs'
import { workspace } from './workspace-state.mjs'

/**
 * Saves the documents and layout, then runs `change` (the request that
 * switches) and reloads the page. If anything fails, the layout keeps
 * saving and the error is thrown.
 *
 * @param {() => Promise<unknown>} change
 * @param {{ state?: object, session?: object, reload?: () => void }} [deps]
 */
export async function switchAndReload(
  change,
  {
    state = workspace,
    session = sessionStore,
    reload = () => window.location.reload(),
  } = {},
) {
  const documents = documentSessionFor(state)
  await documents.flushAll()
  if (documents.hasUnsaved()) {
    throw new Error('A document has changes that could not be saved yet')
  }
  await session.flush()
  session.stop()
  try {
    await change()
  } catch (error) {
    session.start()
    throw error
  }
  reload()
}
