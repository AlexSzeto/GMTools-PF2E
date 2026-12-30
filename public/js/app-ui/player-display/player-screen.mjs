// The players' screen: the background image and the left and right
// portraits, each crossfading when it changes, over the tiled parchment the
// old DM tools showed (whatever the theme). During an encounter a dark
// overlay covers the background, the portraits fade away (they stay in the
// display and come back when it ends) and the turn order shows in the middle.
import { html } from 'htm/preact'
import { useContext, useEffect, useRef, useState } from 'preact/hooks'
import { css, keyframes } from '../../custom-ui/goober-setup.mjs'
import { watchTurnOrder } from '../combat/combat-api.mjs'
import { TurnOrder } from '../combat/turn-order.mjs'
import { campaignImageSrc } from '../documents/document-renderers.mjs'
import { EMPTY_DISPLAY, watchDisplay } from './display-api.mjs'
import { PARCHMENT_IMAGE } from '../theme/parchment-theme.mjs'
import {
  TooltipContext,
  tooltipHandlers,
} from '../../custom-ui/overlays/tooltip.mjs'

/** Crossfade length, the old app's. */
export const FADE_MS = 500

/** How long the pointer stays visible without moving. */
export const POINTER_IDLE_MS = 3000

/** The overlay that darkens the screen during an encounter. */
export const ENCOUNTER_OVERLAY = 'rgba(0, 0, 0, 0.7)'

/** The screen's base, the tiled parchment, in every theme. */
export const SCREEN_BACKGROUND = `#e8d5ae url(${PARCHMENT_IMAGE}) repeat`

/** The screen's own text colour, a brown that reads on the parchment. */
export const SCREEN_TEXT = '#664e47'

/**
 * The tile's size in the GM's miniature of the screen: the tile is 2318px
 * wide, drawn at its own size on a players' screen about 1920px wide, so the
 * miniature scales it to the same share of its width.
 */
export const PARCHMENT_PREVIEW_SIZE = `${((2318 / 1920) * 100).toFixed(1)}% auto`

const fadeIn = keyframes`
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
`

const fadeOut = keyframes`
  from {
    opacity: 1;
  }
  to {
    opacity: 0;
  }
`

const screenClass = css`
  position: fixed;
  inset: 0;
  background: ${SCREEN_BACKGROUND};
  color: ${SCREEN_TEXT};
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
  & .overlay {
    background: ${ENCOUNTER_OVERLAY};
    opacity: 0;
    transition: opacity ${FADE_MS}ms ease-in-out;
    pointer-events: none;
  }
  & .overlay[data-active] {
    opacity: 1;
  }
  & .halves {
    display: grid;
    grid-template-columns: 1fr 1fr;
    pointer-events: none;
  }
  & [data-slot] {
    position: relative;
    width: 100%;
    height: 100%;
    min-width: 0;
    min-height: 0;
  }
  & [data-fade] {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  & [data-fade='in'] {
    animation: ${fadeIn} ${FADE_MS}ms ease-in-out both;
  }
  & [data-fade='out'] {
    animation: ${fadeOut} ${FADE_MS}ms ease-in-out both;
    pointer-events: none;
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
 * The layers of a slot after it changes to `path`: every current layer starts
 * fading out and the new image, if any, is added on top fading in.
 *
 * @param {{ key: number, path: string, fit: string, fade: string }[]} layers
 * @param {{ key: number, path: string, fit: string }|null} next
 */
export function nextLayers(layers, next) {
  const out = layers.map((layer) => ({ ...layer, fade: 'out' }))
  return next ? [...out, { ...next, fade: 'in' }] : out
}

/**
 * One image slot. A new image fades in over the old one while the old one
 * fades out; clearing the slot fades the image out. Faded-out layers are
 * removed once their fade has run. A hidden slot fades its image out the same
 * way and keeps its path, so showing it again fades the image back in.
 *
 * @param {{ slot: string, path: string, fit: string, hidden?: boolean }} props
 */
function Slot({ slot, path: shownPath, fit, hidden = false }) {
  const path = hidden ? '' : shownPath
  const [layers, setLayers] = useState([])
  const count = useRef(0)
  const timers = useRef(new Set())
  useEffect(() => {
    const next = path ? { key: ++count.current, path, fit } : null
    setLayers((current) => nextLayers(current, next))
    const timer = setTimeout(() => {
      timers.current.delete(timer)
      setLayers((current) => current.filter((layer) => layer.fade !== 'out'))
    }, FADE_MS)
    timers.current.add(timer)
  }, [path, fit])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  return html`<div
    data-slot=${slot}
    data-path=${shownPath}
    data-hidden=${hidden || undefined}
  >
    ${layers.map(
      (layer) =>
        html`<div key=${layer.key} data-fade=${layer.fade}>
          <img
            class=${layer.fit}
            src=${campaignImageSrc(layer.path)}
            alt=""
            draggable="false"
          />
        </div>`,
    )}
  </div>`
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen?.()
  else document.documentElement.requestFullscreen?.()
}

/**
 * @param {{ watch?: typeof watchDisplay, watchOrder?: typeof watchTurnOrder }} [props]
 */
export function PlayerScreen({
  watch = watchDisplay,
  watchOrder = watchTurnOrder,
} = {}) {
  const tip = useContext(TooltipContext)
  const [display, setDisplay] = useState(null)
  const [order, setOrder] = useState(null)
  const [idle, setIdle] = useState(false)

  useEffect(() => watch(setDisplay), [watch])
  useEffect(() => watchOrder(setOrder), [watchOrder])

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
  const encounter = Boolean(order?.active)

  return html`<div
    class=${`${screenClass}${idle ? ' idle' : ''}`}
    data-player-screen
    data-cover=${state.cover}
    ...${tooltipHandlers(tip, 'double-click for full screen')}
    onDblClick=${toggleFullscreen}
  >
    ${
      empty &&
      !encounter &&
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
    <div
      class="layer overlay"
      data-overlay
      data-active=${encounter || undefined}
    ></div>
    <${TurnOrder} order=${order} />
    <div class="layer halves">
      <${Slot}
        slot="left"
        path=${state.left}
        fit="portrait"
        hidden=${encounter}
      />
      <${Slot}
        slot="right"
        path=${state.right}
        fit="portrait"
        hidden=${encounter}
      />
    </div>
  </div>`
}
