// Main application entry point for GMTools.
import { render } from 'preact'
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { Page } from './custom-ui/layout/page.mjs'
import { TooltipProvider } from './custom-ui/overlays/tooltip.mjs'
import { currentTheme } from './custom-ui/theme.mjs'
import './app-ui/theme/parchment-theme.mjs'
import { cardsFor } from './app-ui/cards/index.mjs'
import { documentsFor } from './app-ui/documents/index.mjs'
import { partyFor } from './app-ui/party/index.mjs'
import { combatFor } from './app-ui/combat/index.mjs'
import { helpersFor } from './app-ui/helpers/index.mjs'
import { imageGenerationFor } from './app-ui/image-generation/index.mjs'
import { rulesFor } from './app-ui/rules/index.mjs'
import { playerDisplayFor } from './app-ui/player-display/index.mjs'
import { mapEditorFor } from './app-ui/map-editor/index.mjs'
import { builtinsFor } from './app-ui/workspace/builtins.mjs'
import { loadPreviewAppearance } from './app-ui/sound/preview-appearance.mjs'
import { WorkspaceShell } from './app-ui/workspace/workspace-shell.mjs'
import { applyModalMinWidth } from './app-ui/modal-width.mjs'

applyModalMinWidth()
builtinsFor()
documentsFor()
cardsFor()
partyFor()
combatFor()
helpersFor()
rulesFor()
imageGenerationFor()
playerDisplayFor()
mapEditorFor()
// The music previews' backgrounds come from the server's config.
loadPreviewAppearance()

/**
 * Root application component.
 *
 * Subscribes to `currentTheme` so the whole tree re-renders on a theme switch,
 * per the project's theming convention.
 */
function App() {
  const [, setTheme] = useState(currentTheme.value)
  useEffect(() => currentTheme.subscribe(setTheme), [])

  return html`
    <${Page} noPadding>
      <${TooltipProvider}>
        <${WorkspaceShell} />
      <//>
    <//>
  `
}

render(html`<${App} />`, document.getElementById('app'))
