// The GM's Player display column: a 16:9 miniature of the players' screen,
// laid out like it (on the same parchment, the background image filling the
// frame over it, a portrait centered in each half and sized as the players'
// screen sizes it), each image's label and
// clear button above it, and a way to open the screen. Each slot takes an
// image dragged onto it, and its right-click menu offers Select image; the
// background's also switches between covering and fitting the screen, as a
// double-click on it does. During an encounter the
// miniature shows the overlay and the players' turn order, under the
// portraits, which show at a quarter opacity because the players' screen hides
// them.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { watchTurnOrder } from '../combat/combat-api.mjs'
import { TurnOrder } from '../combat/turn-order.mjs'
import { campaignImageSrc } from '../documents/document-renderers.mjs'
import { fetchImageLibrary } from '../images/image-library.mjs'
import {
  endImageDrag,
  isImageDrag,
  readImageDrag,
} from '../images/image-drag.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import {
  DROP_AREA_BORDER_WIDTH,
  dropAreaBorder,
} from '../workspace/drop-area.mjs'
import { PanelActions } from '../workspace/panel-actions.mjs'
import {
  DISPLAY_SLOTS,
  SLOT_LABELS,
  fetchDisplay,
  updateDisplay,
  watchDisplay,
} from './display-api.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import {
  ENCOUNTER_OVERLAY,
  PARCHMENT_PREVIEW_SIZE,
  SCREEN_BACKGROUND,
  SCREEN_TEXT,
} from './player-screen.mjs'

/** The window name the player screen opens in, so a second press reuses it. */
export const PLAYER_WINDOW = 'gmtools-player'

/** Opacity of a portrait the players' screen hides during an encounter. */
export const HIDDEN_OPACITY = 0.25

function panelClass(theme) {
  const idle = dropAreaBorder(theme, false)
  const empty = `${DROP_AREA_BORDER_WIDTH} dashed ${theme.colors.border.primary}`
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 100%;
    /* The background's label sits closer to its image than the panel's gap. */
    & .background-frame {
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.tiny.gap};
    }
    & .screen {
      position: relative;
      width: 100%;
      aspect-ratio: 16 / 9;
      container-type: size;
      --screen-h: 100cqh;
      --screen-w: 100cqw;
      /* The players' screen's parchment, scaled down with it; the
         background image is drawn over it, so the parchment shows around a
         fitted image. */
      background: ${SCREEN_BACKGROUND};
      background-size: ${PARCHMENT_PREVIEW_SIZE};
      border-radius: ${theme.border.radius.small};
      overflow: hidden;
    }
    & .screen > * {
      position: absolute;
      inset: 0;
    }
    & .slot {
      box-sizing: border-box;
      border: ${idle};
      border-radius: ${theme.border.radius.small};
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      color: ${SCREEN_TEXT};
      font-size: ${theme.typography.fontSize.small};
    }
    & .slot[data-empty] {
      border: ${empty};
    }
    & .slot[data-dropping] {
      border: ${dropAreaBorder(theme, true)};
    }
    /* A shown background fills the frame edge to edge: no border, and the
       drop outline is drawn inside it, so nothing moves. */
    & .slot.background:not([data-empty]) {
      border: none;
    }
    & .slot.background[data-dropping]:not([data-empty]) {
      outline: ${dropAreaBorder(theme, true)};
      outline-offset: -${DROP_AREA_BORDER_WIDTH};
    }
    & .slot.background[data-empty] {
      align-items: flex-end;
      padding-bottom: ${theme.spacing.small.padding};
    }
    & .slot.background img {
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
    }
    & .slot.background[data-cover] img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    & .overlay {
      background: ${ENCOUNTER_OVERLAY};
      pointer-events: none;
    }
    & .halves {
      display: grid;
      grid-template-columns: 1fr 1fr;
      pointer-events: none;
    }
    & .half {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      min-width: 0;
      min-height: 0;
    }
    & .portrait-frame {
      position: relative;
      pointer-events: auto;
    }
    & .slot.portrait[data-empty] {
      width: calc(var(--screen-w) * 0.25);
      height: calc(var(--screen-h) * 0.75);
    }
    /* The players' screen's portrait size: 75% of a half of the screen. */
    & .slot.portrait img {
      display: block;
      max-width: calc(var(--screen-w) * 0.375);
      max-height: calc(var(--screen-h) * 0.75);
      object-fit: contain;
    }
    & .slot.portrait[data-hidden] {
      opacity: ${HIDDEN_OPACITY};
    }
    & .slot-header {
      display: flex;
      align-items: center;
      gap: ${theme.spacing.tiny.gap};
      min-width: 0;
    }
    & .portrait-frame > .slot-header {
      position: absolute;
      left: 0;
      right: 0;
      bottom: calc(100% + ${theme.spacing.tiny.gap});
    }
    & .slot-header p {
      flex: 1;
      min-width: 0;
      margin: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: ${theme.typography.fontSize.small};
    }
    & .slot-header p.unset {
      color: ${theme.colors.text.muted};
    }
    /* The portraits' labels sit on the parchment inside the miniature, so
       they take the screen's brown in every theme. */
    & .screen .slot-header p {
      color: ${SCREEN_TEXT};
    }
  `
}

/**
 * @param {{ watch?: typeof watchDisplay,
 *   watchOrder?: typeof watchTurnOrder,
 *   openWindow?: (url: string, name: string) => void,
 *   onSelect?: (slot: string) => void }} props
 *   `onSelect` is a region's Select image: it picks an image for that slot
 */
export function PlayerDisplayPanel({
  watch = watchDisplay,
  watchOrder = watchTurnOrder,
  openWindow = (url, name) => window.open(url, name),
  onSelect = () => {},
}) {
  const theme = currentTheme.value
  const [display, setDisplay] = useState(null)
  const [error, setError] = useState(null)
  const [labels, setLabels] = useState({})
  const [order, setOrder] = useState(null)
  useEffect(() => watchOrder(setOrder), [watchOrder])
  const encounter = Boolean(order?.active)

  useEffect(() => {
    let live = true
    fetchDisplay()
      .then((state) => live && setDisplay((current) => current ?? state))
      .catch((err) => live && setError(err.message))
    const stop = watch(setDisplay)
    return () => {
      live = false
      stop()
    }
  }, [watch])

  const change = async (partial) => {
    setError(null)
    try {
      setDisplay(await updateDisplay(partial))
    } catch (err) {
      setError(err.message)
    }
  }

  const anything = display && DISPLAY_SLOTS.some((slot) => display[slot])

  // A region lights up while an image is dragged over it, and shows it when
  // it is dropped there.
  const [dropping, setDropping] = useState(null)
  const dropProps = (slot) => ({
    ondragover: (event) => {
      if (!isImageDrag(event)) return
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
      if (dropping !== slot) setDropping(slot)
    },
    ondragleave: (event) => {
      if (event.currentTarget.contains(event.relatedTarget)) return
      setDropping((current) => (current === slot ? null : current))
    },
    ondrop: (event) => {
      setDropping(null)
      if (!isImageDrag(event)) return
      event.preventDefault()
      const image = readImageDrag(event)
      endImageDrag()
      if (image) change({ [slot]: image.path })
    },
  })
  // Whether the background covers the screen or fits inside it.
  const toggleCover = () => {
    if (display) change({ cover: !display.cover })
  }
  const slotMenu = (event, slot) => {
    event.preventDefault()
    showContextMenu({
      x: event.clientX,
      y: event.clientY,
      items: [
        {
          id: 'select-image',
          label: 'Select Image',
          icon: 'image',
          run: () => onSelect(slot),
        },
        ...(slot === 'background'
          ? [
              display?.cover
                ? {
                    id: 'fit-screen',
                    label: 'Fit the Screen',
                    icon: 'collapse-right',
                    run: toggleCover,
                  }
                : {
                    id: 'cover-screen',
                    label: 'Cover the Screen',
                    icon: 'expand-right',
                    run: toggleCover,
                  },
            ]
          : []),
      ],
    })
  }

  // Each shown image's label from the library, read again when an image
  // the panel has no label for comes up.
  const shown = DISPLAY_SLOTS.map((slot) => display?.[slot]).filter(Boolean)
  const missing = shown.some((path) => !(path in labels))
  useEffect(() => {
    if (!missing) return
    let live = true
    fetchImageLibrary()
      .then((images) => {
        if (!live) return
        const next = {}
        for (const image of images) next[image.path] = image.label
        for (const path of shown) if (!(path in next)) next[path] = null
        setLabels(next)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [missing, shown.join('|')])
  const labelOf = (path) => labels[path] || path.split('/').pop()

  // A slot's label and clear button: the image's label, or the slot's name
  // when it has none.
  const slotHeader = (slot) => {
    const path = display?.[slot] ?? ''
    const name = SLOT_LABELS[slot].toLowerCase()
    return html`<div class="slot-header" data-slot-header=${slot}>
      <p data-slot-label class=${path ? undefined : 'unset'}>
        ${path ? labelOf(path) : SLOT_LABELS[slot]}
      </p>
      <${Button}
        size="tiny"
        icon="x"
        color="transparent"
        tooltip=${`clear the ${name}`}
        aria-label=${`Clear the ${name}`}
        disabled=${!path}
        onClick=${() => change({ [slot]: '' })}
      />
    </div>`
  }

  // A portrait slot with its header just above it, kept out of the layout so
  // the image is placed and sized as on the players' screen.
  const portraitView = (slot) =>
    html`<div class="portrait-frame">
      ${slotHeader(slot)} ${slotView(slot)}
    </div>`

  // One slot of the miniature: the image, or a dashed outline when it has
  // none (its header names it).
  const slotView = (slot) => {
    const path = display?.[slot] ?? ''
    const portrait = slot !== 'background'
    return html`<div
      class=${`slot ${portrait ? 'portrait' : 'background'}`}
      data-display-slot=${slot}
      data-empty=${path ? undefined : ''}
      data-cover=${!portrait && display?.cover ? '' : undefined}
      data-hidden=${portrait && encounter ? '' : undefined}
      data-dropping=${dropping === slot ? '' : undefined}
      onContextMenu=${(event) => slotMenu(event, slot)}
      onDblClick=${portrait ? undefined : toggleCover}
      ...${dropProps(slot)}
    >
      ${
        path
          ? html`<img src=${campaignImageSrc(path)} alt="" draggable="false" />`
          : ''
      }
    </div>`
  }

  return html`<div class=${panelClass(theme)} data-player-display-panel>
    <${PanelActions} label="Player display actions">
      <${Button}
        size="small"
        color="primary"
        icon="arrow-out-up-right-square"
        tooltip="open the player display in its own window"
        onClick=${() => openWindow('/player', PLAYER_WINDOW)}
        >Open<//
      >
      <${Button}
        size="small"
        icon="trash"
        disabled=${!anything}
        onClick=${() => change({ background: '', left: '', right: '' })}
        >Clear All<//
      >
    <//>
    <${ErrorPanel} error=${error} />
    <div class="background-frame">
      ${slotHeader('background')}
      <div class="screen" data-screen-preview>
        ${slotView('background')}
        ${
          encounter &&
          html`<div class="overlay" data-overlay></div>
            <${TurnOrder} order=${order} />`
        }
        <div class="halves">
          <div class="half">${portraitView('left')}</div>
          <div class="half">${portraitView('right')}</div>
        </div>
      </div>
    </div>
    <${Caption} style=${{ margin: 0 }}
      >Send images from a right-click on any image, drag one onto a region, or
      right-click a region to select one. Double-click the background to cover
      or fit the screen. On another device, open /player on this server.<//
    >
  </div>`
}
