// Workspace shell: top menu, file browser, columns and footer filling the window.
import { html } from 'htm/preact'
import { useEffect } from 'preact/hooks'
import { styled } from '../../custom-ui/goober-setup.mjs'
import { loadCampaign } from './campaign-api.mjs'
import { Columns } from './columns.mjs'
import { FileBrowser } from './file-browser.mjs'
import { FloatingPanelHost } from './floating-panel-host.mjs'
import { Footer } from './footer.mjs'
import { FullPanelHost } from './full-panel-host.mjs'
import { PanelTray } from './panel-tray.mjs'
import { panels } from './panel-registry.mjs'
import { TopMenu } from './top-menu.mjs'
import { workspace } from './workspace-state.mjs'

const Grid = styled('div')`
  position: relative;
  height: 100vh;
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr) auto;
  grid-template-areas:
    'menu menu'
    'files columns'
    'footer footer';
  overflow: hidden;
`

/**
 * @param {{ state?: object, registry?: object, load?: boolean, children?: any }} props
 *   `registry` is the panel registry (defaults to the app's). `load` fetches the
 *   campaign on mount (default true). `children` render inside the grid after
 *   the regions.
 */
export function WorkspaceShell({
  state = workspace,
  registry = panels,
  load = true,
  children,
}) {
  useEffect(() => {
    if (load) loadCampaign(state)
  }, [])
  return html`
    <${Grid}>
      <${TopMenu} state=${state} />
      <${FileBrowser} state=${state} />
      <${Columns} state=${state} />
      <${FullPanelHost} registry=${registry} />
      <${Footer} state=${state}><${PanelTray} registry=${registry} /><//>
      <${FloatingPanelHost} registry=${registry} />
      ${children}
    <//>
  `
}
