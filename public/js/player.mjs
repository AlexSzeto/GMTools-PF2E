// Entry point of the players' screen (/player).
import { render } from 'preact'
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { Page } from './custom-ui/layout/page.mjs'
import { currentTheme } from './custom-ui/theme.mjs'
import './app-ui/theme/parchment-theme.mjs'
import { TooltipProvider } from './custom-ui/overlays/tooltip.mjs'
import { PlayerScreen } from './app-ui/player-display/player-screen.mjs'

/** Subscribes to `currentTheme`, per the project's theming convention. */
function Player() {
  const [, setTheme] = useState(currentTheme.value)
  useEffect(() => currentTheme.subscribe(setTheme), [])

  return html`
    <${Page} noPadding>
      <${TooltipProvider}>
        <${PlayerScreen} />
      <//>
    <//>
  `
}

render(html`<${Player} />`, document.getElementById('app'))
