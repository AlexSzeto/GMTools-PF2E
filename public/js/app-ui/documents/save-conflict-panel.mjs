// The modal shown when a save is refused because the document was changed
// somewhere else (another tab or device) after it was opened here. The GM
// keeps the saved version, overwrites it with theirs, or saves theirs as a
// copy.
import { html } from 'htm/preact'
import { MODAL_ACTIONS_STYLE } from '../modal-actions.mjs'
import { useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'

function panelClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    p {
      margin: 0;
    }
  `
}

function choicesClass(theme) {
  return css`
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: ${theme.spacing.small.gap};
  `
}

/**
 * @param {{ path: string, state: object, session: object, close: () => void }} props
 *   `session` is the document session holding the conflict
 */
export function SaveConflictPanel({ path, state, session, close }) {
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const theme = currentTheme.value
  const title = state.documentTitle(path)

  if (!session.conflictFor(path)) {
    return html`<div class=${panelClass(theme)} data-save-conflict>
      <p>${title} is saved.</p>
    </div>`
  }

  const choose = (id, run) => async () => {
    setBusy(id)
    setError(null)
    try {
      await run()
      close()
    } catch (err) {
      setError(`Could not do that: ${err.message}`)
    } finally {
      setBusy(null)
    }
  }

  const keep = choose('keep', () => session.keepServer(path))
  const overwrite = choose('overwrite', () => session.overwrite(path))
  const copy = choose('copy', async () => {
    const info = await session.saveCopy(path)
    if (info) {
      state.openColumn(
        { kind: 'document', path: info.path },
        { title: info.label, placement: 'beside' },
      )
    }
  })

  return html`<div class=${panelClass(theme)} data-save-conflict>
    <p>
      <strong>${title}</strong> was changed somewhere else (another tab or
      device) after you opened it here, so your latest edits have not been
      saved.
    </p>
    <${Caption}>
      Keep the saved version to drop your edits, overwrite it with yours, or
      save yours as a separate copy beside it. The version you overwrite is kept
      in the document's history.
    <//>
    <${ErrorPanel} error=${error} />
    <div
      class=${choicesClass(theme)}
      style=${MODAL_ACTIONS_STYLE}
      data-modal-actions
    >
      <${Button}
        size="small"
        icon="file"
        color="secondary"
        disabled=${busy !== null}
        loading=${busy === 'keep'}
        onClick=${keep}
        >Keep the saved version<//
      >
      <${Button}
        size="small"
        icon="copy"
        color="secondary"
        disabled=${busy !== null}
        loading=${busy === 'copy'}
        onClick=${copy}
        >Save mine as a copy<//
      >
      <${Button}
        size="small"
        icon="save"
        color="danger"
        disabled=${busy !== null}
        loading=${busy === 'overwrite'}
        onClick=${overwrite}
        >Overwrite with mine<//
      >
    </div>
  </div>`
}
