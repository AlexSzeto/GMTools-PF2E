// The GM's Player display column: what the players' screen shows, each image
// over its label with a clear button, the cover switch and a way to open the
// screen.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { ToggleSwitch } from '../../custom-ui/io/toggle-switch.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, HorizontalEdgesLayout } from '../../custom-ui/themed-base.mjs'
import { campaignImageSrc } from '../documents/document-renderers.mjs'
import { fetchImageLibrary } from '../images/image-library.mjs'
import { PanelActions } from '../workspace/panel-actions.mjs'
import {
  DISPLAY_SLOTS,
  SLOT_LABELS,
  fetchDisplay,
  updateDisplay,
  watchDisplay,
} from './display-api.mjs'
import { ErrorPanel } from '../error-panel.mjs'

/** The window name the player screen opens in, so a second press reuses it. */
export const PLAYER_WINDOW = 'gmtools-player'

function panelClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 100%;
    & .slots {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: ${theme.spacing.small.gap};
    }
    & .slot {
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.tiny.gap};
      min-width: 0;
    }
    & .thumb {
      aspect-ratio: 4 / 3;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: ${theme.border.radius.small};
      background: ${theme.colors.background.tertiary};
      color: ${theme.colors.text.muted};
      font-size: ${theme.typography.fontSize.small};
      overflow: hidden;
    }
    & .thumb img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    & .slot p {
      margin: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `
}

/**
 * @param {{ watch?: typeof watchDisplay, openWindow?: (url: string, name: string) => void }} props
 */
export function PlayerDisplayPanel({
  watch = watchDisplay,
  openWindow = (url, name) => window.open(url, name),
}) {
  const theme = currentTheme.value
  const [display, setDisplay] = useState(null)
  const [error, setError] = useState(null)
  const [labels, setLabels] = useState({})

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

  return html`<div class=${panelClass(theme)} data-player-display-panel>
    <${PanelActions} label="Player display actions">
      <${Button}
        size="small"
        color="primary"
        icon="arrow-out-up-right-square"
        title="Open the player display in its own window"
        onClick=${() => openWindow('/player', PLAYER_WINDOW)}
        >Open<//
      >
      <${Button}
        size="small"
        icon="trash"
        disabled=${!anything}
        onClick=${() => change({ background: '', left: '', right: '' })}
        >Clear all<//
      >
    <//>
    <${ErrorPanel} error=${error} />
    <div class="slots">
      ${DISPLAY_SLOTS.map((slot) => {
        const path = display?.[slot] ?? ''
        return html`<div class="slot" key=${slot} data-display-slot=${slot}>
          <${HorizontalEdgesLayout}>
            <${Caption} style=${{ margin: 0 }}>${SLOT_LABELS[slot]}<//>
            <${Button}
              size="tiny"
              icon="x"
              color="transparent"
              title=${`Clear the ${SLOT_LABELS[slot].toLowerCase()}`}
              aria-label=${`Clear the ${SLOT_LABELS[slot].toLowerCase()}`}
              disabled=${!path}
              onClick=${() => change({ [slot]: '' })}
            />
          <//>
          <div class="thumb">
            ${
              path
                ? html`<img src=${campaignImageSrc(path)} alt="" />`
                : 'Empty'
            }
          </div>
          <p data-slot-label>${path ? labelOf(path) : ' '}</p>
        </div>`
      })}
    </div>
    <${ToggleSwitch}
      id="player-display-cover"
      size="small"
      label="Background covers the screen"
      checked=${display?.cover ?? false}
      disabled=${!display}
      onChange=${(e) => change({ cover: e.target.checked })}
    />
    <${Caption} style=${{ margin: 0 }}
      >Send images from a right-click on any image. On another device, open
      /player on this server.<//
    >
  </div>`
}
