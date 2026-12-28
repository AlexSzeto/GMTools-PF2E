// The picture picker of the card editor: the campaign's card illustrations
// and its image library, filtered by what is typed.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { Input } from '../../custom-ui/io/input.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { fetchImageLibrary } from '../images/image-library.mjs'
import { ResultItem, ResultList } from '../result-list.mjs'
import { CARD_ART_PREFIX, fetchCardIllustrations } from './card-api.mjs'

/**
 * A modal listing the campaign's card illustrations and image library to
 * pick a card's picture from.
 */
export function IllustrationPicker({ onPick, onClose }) {
  const [paths, setPaths] = useState(null)
  const [error, setError] = useState(null)
  const [text, setText] = useState('')
  useEffect(() => {
    Promise.all([
      fetchCardIllustrations().catch(() => []),
      fetchImageLibrary().catch(() => []),
    ])
      .then(([art, images]) =>
        setPaths([
          ...art.map((path) => `${CARD_ART_PREFIX}${path}`),
          ...images.map((image) => image.path),
        ]),
      )
      .catch((err) => setError(err.message))
  }, [])
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = (paths ?? []).filter((path) =>
    words.every((word) => path.toLowerCase().includes(word)),
  )
  return html`<${Modal}
    isOpen=${true}
    onClose=${onClose}
    title="Pick an illustration"
    size="medium"
  >
    <div data-illustration-picker>
      <${Input}
        label="Filter pictures"
        id="card-illustration-filter"
        size="small"
        widthScale="full"
        value=${text}
        onInput=${(e) => setText(e.target.value)}
      />
      <${ErrorPanel} error=${error} />
      ${paths === null && !error && html`<${Caption}>Loading pictures…<//>`}
      ${
        paths?.length === 0 &&
        html`<${Caption}>The campaign has no pictures yet.<//>`
      }
      ${
        shown.length > 0 &&
        html`<${ResultList} label="Pictures" rows=${8}>
          ${shown.map(
            (path) =>
              html`<${ResultItem}
                key=${path}
                data-picture=${path}
                onClick=${() => onPick(path)}
                >${path}<//
              >`,
          )}
        <//>`
      }
    </div>
  <//>`
}
