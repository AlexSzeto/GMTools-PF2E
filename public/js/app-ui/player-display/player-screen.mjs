// The players' screen: the background image and the left and right
// portraits, each crossfading when it changes.
import { html } from 'htm/preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { TransitionViewer } from '../../custom-ui/media/transition-viewer.mjs'
import { campaignImageSrc } from '../documents/document-renderers.mjs'
import { EMPTY_DISPLAY, watchDisplay } from './display-api.mjs'

/** Crossfade length, the old app's. */
export const FADE_MS = 500

/** How long the pointer stays visible without moving. */
export const POINTER_IDLE_MS = 3000

const screenClass = css`
  position: fixed;
  inset: 0;
  background: #000;
  color: #888;
  overflow: hidden;
  user-select: none;
  &.idle,
  &.idle * {
    cursor: none;
  }
  & .layer {
    position: absolute;
    inset: 0;
  }
  & .halves {
    display: grid;
    grid-template-columns: 1fr 1fr;
    pointer-events: none;
  }
  & [data-slot],
  & .transition-viewer {
    width: 100%;
    height: 100%;
    min-width: 0;
    min-height: 0;
  }
  & img.contain {
    max-width: calc(100vw - 2em);
    max-height: calc(100vh - 2em);
    object-fit: contain;
  }
  & img.cover {
    width: 100vw;
    height: 100vh;
    object-fit: cover;
  }
  & img.portrait {
    max-width: 75%;
    max-height: 75%;
    object-fit: contain;
    border-radius: 1em;
    box-shadow: 0 0.5em 2em rgba(0, 0, 0, 0.6);
  }
  & .waiting {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: sans-serif;
    font-size: 1rem;
    letter-spacing: 0.05em;
  }
`

/**
 * One crossfading image slot.
 * @param {{ slot: string, path: string, fit: string }} props
 */
function Slot({ slot, path, fit }) {
  const viewer = useRef(null)
  useEffect(() => {
    viewer.current?.transitionTo(
      path
        ? html`<img
            key=${`${fit}:${path}`}
            class=${fit}
            src=${campaignImageSrc(path)}
            alt=""
            draggable="false"
          />`
        : null,
    )
  }, [path, fit])
  return html`<div data-slot=${slot} data-path=${path}>
    <${TransitionViewer} ref=${viewer} transitionMs=${FADE_MS} />
  </div>`
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen?.()
  else document.documentElement.requestFullscreen?.()
}

/**
 * @param {{ watch?: typeof watchDisplay }} [props]
 */
export function PlayerScreen({ watch = watchDisplay } = {}) {
  const [display, setDisplay] = useState(null)
  const [idle, setIdle] = useState(false)

  useEffect(() => watch(setDisplay), [watch])

  useEffect(() => {
    let timer = setTimeout(() => setIdle(true), POINTER_IDLE_MS)
    const moved = () => {
      setIdle(false)
      clearTimeout(timer)
      timer = setTimeout(() => setIdle(true), POINTER_IDLE_MS)
    }
    window.addEventListener('pointermove', moved)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointermove', moved)
    }
  }, [])

  const state = display ?? EMPTY_DISPLAY
  const empty = !state.background && !state.left && !state.right

  return html`<div
    class=${`${screenClass}${idle ? ' idle' : ''}`}
    data-player-screen
    data-cover=${state.cover}
    title="Double-click for full screen"
    onDblClick=${toggleFullscreen}
  >
    ${
      empty &&
      html`<div class="waiting">
        ${display ? 'Waiting for the GM' : 'Connecting…'}
      </div>`
    }
    <div class="layer">
      <${Slot}
        slot="background"
        path=${state.background}
        fit=${state.cover ? 'cover' : 'contain'}
      />
    </div>
    <div class="layer halves">
      <${Slot} slot="left" path=${state.left} fit="portrait" />
      <${Slot} slot="right" path=${state.right} fit="portrait" />
    </div>
  </div>`
}
