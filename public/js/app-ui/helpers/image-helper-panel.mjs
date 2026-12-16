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

/** "portrait-iga" → "Portrait Iga". */
export function imageTitle(name) {
  return String(name ?? '')
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ')
}

/** An image's text: its library label, or a title from its file name. */
export function imageText(image) {
  return (image.label || imageTitle(image.name)).replace(/[[\]]/g, '')
}

/**
 * The markdown for an image, with each path segment URL-encoded: an inline
 * image, or with `asLink` a link to it.
 */
export function imageMarkdown(image, { asLink = false } = {}) {
  const path = image.path.split('/').map(encodeURIComponent).join('/')
  return `${asLink ? '' : '!'}[${imageText(image)}](${path})`
}

/**
 * The Insert image helper: the Images panel picking an image. Choosing one
 * puts it at the editor's cursor; Generate opens Generate Media for this
 * editor, so a kept image goes in here.
 *
 * @param {{ target?: string, close: () => void, state?: object,
 *   onGenerate?: (target: string) => void }} props
 */
export function ImageHelperPanel({
  target,
  close,
  state = workspace,
  onGenerate = () => {},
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
      autoFocus
      onGenerate=${() => {
        onGenerate(target)
        close()
      }}
    />
  <//>`
}
