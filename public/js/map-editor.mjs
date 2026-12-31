// Entry point of the map editor (/map-editor). It is reached by its
// address until the editor is usable (.claude/rules/client.md, Navigation
// Registration).
import { render } from 'preact'
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { Page } from './custom-ui/layout/page.mjs'
import { currentTheme } from './custom-ui/theme.mjs'
import './app-ui/theme/parchment-theme.mjs'
import { TooltipProvider } from './custom-ui/overlays/tooltip.mjs'
import { applyModalMinWidth } from './app-ui/modal-width.mjs'
import { MapEditorPage } from './app-ui/map-editor/map-editor-page.mjs'
import { loadMenuShortcuts } from './app-ui/workspace/shortcuts.mjs'

applyModalMinWidth()
// The combinations set in Settings, for the top bar's entries.
loadMenuShortcuts()

/** Subscribes to `currentTheme`, per the project's theming convention. */
function MapEditor() {
  const [, setTheme] = useState(currentTheme.value)
  useEffect(() => currentTheme.subscribe(setTheme), [])

  return html`
    <${Page} noPadding>
      <${TooltipProvider}>
        <${MapEditorPage} />
      <//>
    <//>
  `
}

render(html`<${MapEditor} />`, document.getElementById('app'))
