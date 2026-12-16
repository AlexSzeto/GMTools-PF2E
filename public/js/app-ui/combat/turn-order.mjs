// The turn order on the players' screen: PC names, runs of NPCs as "NPCs",
// the current line marked, and the round. It fades in when combat starts and
// out when it ends. It only ever gets the players' view of combat, so no HP
// or notes reach the page.
import { html } from 'htm/preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { css, keyframes } from '../../custom-ui/goober-setup.mjs'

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
  top: 1.5em;
  right: 1.5em;
  min-width: 12em;
  max-width: 30vw;
  max-height: calc(100vh - 3em);
  overflow: hidden;
  padding: 0.75em 1em;
  border-radius: 0.75em;
  background: rgba(0, 0, 0, 0.72);
  box-shadow: 0 0.5em 2em rgba(0, 0, 0, 0.6);
  color: #ddd;
  font-family: sans-serif;
  font-size: clamp(1rem, 2.2vh, 1.6rem);
  pointer-events: none;
  &[data-fade='in'] {
    animation: ${fadeIn} ${TURN_ORDER_FADE_MS}ms ease-in-out both;
  }
  &[data-fade='out'] {
    animation: ${fadeOut} ${TURN_ORDER_FADE_MS}ms ease-in-out both;
  }
  & .round {
    margin-bottom: 0.4em;
    font-size: 0.8em;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #999;
  }
  & ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  & li {
    padding: 0.15em 0 0.15em 1.2em;
    position: relative;
    white-space: nowrap;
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
  & li[data-current]::before {
    content: '▶';
    position: absolute;
    left: 0;
    font-size: 0.8em;
    top: 0.3em;
  }
`

/**
 * @param {{ order: { active: boolean, round: number, rows: object[] }|null }} props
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
    <div class="round">Round ${shown.round}</div>
    <ol>
      ${shown.rows.map(
        (row, i) =>
          html`<li
            key=${i}
            class=${row.npc ? 'npc' : 'pc'}
            data-current=${row.current || undefined}
          >
            ${row.name}
          </li>`,
      )}
    </ol>
  </div>`
}
