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
 * The text and three choices of a refused save, for any kind of record.
 * Each choice runs its callback, then closes; a failure shows in an
 * ErrorPanel and leaves the choices up.
 *
 * @param {{ name: string, kind?: string, onKeep: () => Promise<void>|void, onOverwrite: () => Promise<void>|void, onCopy: () => Promise<void>|void, close: () => void }} props
 *   `name` names the record and `kind` says what it is (`document`, `map`)
 */
export function SaveConflictChoices({
  name,
  kind = 'document',
  onKeep,
  onOverwrite,
  onCopy,
  close,
}) {
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const theme = currentTheme.value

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

  return html`<div class=${panelClass(theme)} data-save-conflict>
    <p>
      <strong>${name}</strong> was changed somewhere else (another tab or
      device) after you opened it here, so your latest edits have not been
      saved.
    </p>
    <${Caption}>
      Keep the saved version to drop your edits, overwrite it with yours, or
      save yours as a separate copy beside it. The version you overwrite is kept
      in the ${kind}'s history.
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
        onClick=${choose('keep', onKeep)}
        >Keep the Saved Version<//
      >
      <${Button}
        size="small"
        icon="copy"
        color="secondary"
        disabled=${busy !== null}
        loading=${busy === 'copy'}
        onClick=${choose('copy', onCopy)}
        >Save Mine as a Copy<//
      >
      <${Button}
        size="small"
        icon="save"
        color="danger"
        disabled=${busy !== null}
        loading=${busy === 'overwrite'}
        onClick=${choose('overwrite', onOverwrite)}
        >Overwrite with Mine<//
      >
    </div>
  </div>`
}

/**
 * @param {{ path: string, state: object, session: object, close: () => void }} props
 *   `session` is the document session holding the conflict
 */
export function SaveConflictPanel({ path, state, session, close }) {
  const theme = currentTheme.value
  const title = state.documentTitle(path)

  if (!session.conflictFor(path)) {
    return html`<div class=${panelClass(theme)} data-save-conflict>
      <p>${title} is saved.</p>
    </div>`
  }

  return html`<${SaveConflictChoices}
    name=${title}
    onKeep=${() => session.keepServer(path)}
    onOverwrite=${() => session.overwrite(path)}
    onCopy=${async () => {
      const info = await session.saveCopy(path)
      if (info) {
        state.openColumn(
          { kind: 'document', path: info.path },
          { title: info.label, placement: 'beside' },
        )
      }
    }}
    close=${close}
  />`
}
