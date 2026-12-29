// The Insert image helper: the Images panel in its picking mode; choosing an
// image puts a markdown image at the editor's cursor.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { VerticalLayout } from '../../custom-ui/themed-base.mjs'
import { ImagesPanel } from '../images/images-panel.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import {
  holdEditor,
  insertIntoEditor,
  releaseEditor,
  settleEditor,
} from './editor-targets.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { imageMarkdown } from '../media-markdown.mjs'

// The markdown helpers moved to media-markdown.mjs; these names stay here.
export { imageMarkdown, imageText, imageTitle } from '../media-markdown.mjs'

/**
 * The Insert image helper: the Images panel picking an image. Choosing one
 * puts it at the editor's cursor; Generate opens Generate Media for this
 * editor, so a kept image goes in here.
 *
 * @param {{ target?: string, close: () => void, state?: object,
 *   onGenerate?: (target: string) => void, query?: string }} props
 *   `query` starts the filter: the text selected in the editor
 */
export function ImageHelperPanel({
  target,
  close,
  state = workspace,
  onGenerate = () => {},
  query = '',
}) {
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!target) return
    holdEditor(target, 'image-helper')
    return () => {
      releaseEditor(target, 'image-helper')
      setTimeout(() => settleEditor(target), 0)
    }
  }, [target])

  const choose = (image) => {
    releaseEditor(target, 'image-helper')
    if (!insertIntoEditor(target, imageMarkdown(image))) {
      setError('The editor this helper came from is closed.')
      return
    }
    close()
  }

  return html`<${VerticalLayout} gap="medium">
    <${ErrorPanel} error=${error} />
    <${ImagesPanel}
      state=${state}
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
