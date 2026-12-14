// The GM's Player display panel: what the players' screen shows, with a
// clear button per slot, the cover switch and a way to open the screen.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Pill } from '../../custom-ui/io/pill.mjs'
import { ToggleSwitch } from '../../custom-ui/io/toggle-switch.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import {
  Caption,
  HorizontalEdgesLayout,
  HorizontalLayout,
} from '../../custom-ui/themed-base.mjs'
import { campaignImageSrc } from '../documents/document-renderers.mjs'
import {
  DISPLAY_SLOTS,
  SLOT_LABELS,
  fetchDisplay,
  updateDisplay,
  watchDisplay,
} from './display-api.mjs'

/** The window name the player screen opens in, so a second press reuses it. */
export const PLAYER_WINDOW = 'gmtools-player'

function panelClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 460px;
    max-width: 100%;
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
  const [connected, setConnected] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    let live = true
    fetchDisplay()
      .then((state) => live && setDisplay((current) => current ?? state))
      .catch((err) => live && setError(err.message))
    const stop = watch((state) => {
      setConnected(true)
      setDisplay(state)
    }, setConnected)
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

  return html`<div class=${panelClass(theme)} data-player-display-panel>
    <${HorizontalEdgesLayout}>
      <${Caption} style=${{ margin: 0 }}>What the players see<//>
      <${Pill}
        size="small"
        variant="outlined"
        color=${connected ? 'success' : 'warning'}
        >${connected ? 'live' : 'connecting'}<//
      >
    <//>
    ${error && html`<${Caption} role="alert">${error}<//>`}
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
          <p title=${path}>${path ? path.split('/').pop() : ' '}</p>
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
    <${HorizontalLayout} gap="small">
      <${Button}
        size="small"
        color="primary"
        icon="arrow-out-up-right-square"
        onClick=${() => openWindow('/player', PLAYER_WINDOW)}
        >Open player display<//
      >
      <${Button}
        size="small"
        icon="trash"
        disabled=${!anything}
        onClick=${() => change({ background: '', left: '', right: '' })}
        >Clear all<//
      >
    <//>
    <${Caption} style=${{ margin: 0 }}
      >Send images from a right-click on any image. On another device, open
      /player on this server.<//
    >
  </div>`
}
