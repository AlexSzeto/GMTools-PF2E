// The Insert audio helper: the Audio panel in its picking mode; choosing a
// track puts an audio link (a music preview in view mode) at the editor's
// cursor.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { VerticalLayout } from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { audioMarkdown } from '../media-markdown.mjs'
import { SoundPanel } from '../sound/sound-panel.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import {
  holdEditor,
  insertIntoEditor,
  releaseEditor,
  settleEditor,
} from './editor-targets.mjs'

/**
 * The Insert audio helper: the Audio panel picking a track. Choosing one puts
 * `[Label](audio:path)` at the editor's cursor; Generate opens Generate Media
 * for this editor, so a kept track goes in here.
 *
 * @param {{ target?: string, close: () => void, state?: object,
 *   links?: object, onGenerate?: (target: string) => void, query?: string }} props
 *   `query` starts the filter: the text selected in the editor
 */
export function AudioHelperPanel({
  target,
  close,
  state = workspace,
  links = linkActions,
  onGenerate = () => {},
  query = '',
}) {
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!target) return
    holdEditor(target, 'audio-helper')
    return () => {
      releaseEditor(target, 'audio-helper')
      setTimeout(() => settleEditor(target), 0)
    }
  }, [target])

  const choose = (track) => {
    releaseEditor(target, 'audio-helper')
    if (!insertIntoEditor(target, audioMarkdown(track))) {
      setError('The editor this helper came from is closed.')
      return
    }
    close()
  }

  return html`<${VerticalLayout} gap="medium">
    <${ErrorPanel} error=${error} />
    <${SoundPanel}
      state=${state}
      links=${links}
      onPick=${choose}
      initialFilter=${query}
      autoFocus
      onGenerate=${() => {
        onGenerate(target)
        close()
      }}
    />
  <//>`
}
