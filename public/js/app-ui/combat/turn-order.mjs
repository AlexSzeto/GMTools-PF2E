// The turn order on the players' screen: PC names, runs of NPCs as "NPCs",
// the current line marked. It sits in the middle of the screen, fades in
// when an encounter starts and out when it ends. It only ever gets the
// players' view of combat, so no HP or notes reach the page.
//
// Every size is in em off one font size taken from the screen's height,
// `--screen-h` (100vh unless an ancestor sets it), so the GM's miniature of
// the screen draws it in proportion.
import { html } from 'htm/preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { css, keyframes } from '../../custom-ui/goober-setup.mjs'
import { Icon } from '../../custom-ui/layout/icon.mjs'

/** Fade length, the player screen's crossfade. */
export const TURN_ORDER_FADE_MS = 500

const fadeIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`

const fadeOut = keyframes`
  from { opacity: 1; }
  to { opacity: 0; }
`

const orderClass = css`
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  color: #ddd;
  font-family: sans-serif;
  font-size: calc(var(--screen-h, 100vh) * 0.044);
  pointer-events: none;
  &[data-fade='in'] {
    animation: ${fadeIn} ${TURN_ORDER_FADE_MS}ms ease-in-out both;
  }
  &[data-fade='out'] {
    animation: ${fadeOut} ${TURN_ORDER_FADE_MS}ms ease-in-out both;
  }
  & ol {
    margin: 0;
    padding: 0;
    list-style: none;
    max-width: 80%;
    max-height: 90%;
    overflow: hidden;
  }
  & li {
    display: flex;
    align-items: center;
    gap: 0.25em;
    padding: 0.1em 0;
    white-space: nowrap;
  }
  & li .turn {
    flex: none;
    width: 1em;
    height: 1em;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  & li .name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  & li.npc {
    color: #b88;
  }
  & li[data-current] {
    font-weight: bold;
    color: #fff;
  }
`

/**
 * @param {{ order: { active: boolean, rows: object[] }|null }} props
 */
export function TurnOrder({ order }) {
  // The last order shown, kept while it fades out after combat ends.
  const [shown, setShown] = useState(null)
  const [fade, setFade] = useState('in')
  const timer = useRef(null)

  useEffect(() => {
    clearTimeout(timer.current)
    if (order?.active) {
      setShown(order)
      setFade('in')
      return
    }
    setFade('out')
    timer.current = setTimeout(() => setShown(null), TURN_ORDER_FADE_MS)
  }, [order])
  useEffect(() => () => clearTimeout(timer.current), [])

  if (!shown) return null
  return html`<div
    class=${orderClass}
    data-turn-order
    data-fade=${fade}
    aria-label="Turn order"
  >
    <ol>
      ${shown.rows.map(
        (row, i) =>
          html`<li
            key=${i}
            class=${row.npc ? 'npc' : 'pc'}
            data-current=${row.current || undefined}
          >
            <span class="turn"
              >${row.current && html`<${Icon} name="chevron-right" size="1em" />`}</span
            >
            <span class="name">${row.name}</span>
          </li>`,
      )}
    </ol>
  </div>`
}
