// Workspace shell: top menu, file browser, columns and footer filling the window.
import { html } from 'htm/preact'
import { useEffect } from 'preact/hooks'
import { styled } from '../../custom-ui/goober-setup.mjs'
import { loadCampaign } from './campaign-api.mjs'
import { builtinsFor } from './builtins.mjs'
import { Columns } from './columns.mjs'
import { ContextMenuHost } from './context-menu.mjs'
import { FileBrowser } from './file-browser.mjs'
import { FloatingPanelHost } from './floating-panel-host.mjs'
import { Footer } from './footer.mjs'
import { FullPanelHost } from './full-panel-host.mjs'
import { createLinkActions, linkActions } from './link-actions.mjs'
import { PanelTray } from './panel-tray.mjs'
import { createPanelRegistry, panels } from './panel-registry.mjs'
import { TopMenu } from './top-menu.mjs'
import { createWorkspaceState, workspace } from './workspace-state.mjs'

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
 * A separate workspace (state, panel registry and link model wired together,
 * with the built-ins registered). The app uses the shared module instances;
 * tests use this.
 *
 * @param {{ now?: () => Date, builtins?: boolean }} [options]
 */
export function createWorkspace({ now, builtins = true } = {}) {
  const state = createWorkspaceState({ now })
  const registry = createPanelRegistry({ state })
  const links = createLinkActions({ state, registry })
  if (builtins) builtinsFor({ state, registry, links })
  return { state, registry, links }
}

/**
 * @param {{ state?: object, registry?: object, links?: object, load?: boolean, children?: any }} props
 *   `state`, `registry` and `links` default to the app's. `load` fetches the
 *   campaign on mount (default true). `children` render inside the grid after
 *   the regions.
 */
export function WorkspaceShell({
  state = workspace,
  registry = panels,
  links = linkActions,
  load = true,
  children,
}) {
  useEffect(() => {
    if (load) loadCampaign(state)
  }, [])
  return html`
    <${Grid}>
      <${TopMenu} state=${state} />
      <${FileBrowser} state=${state} links=${links} />
      <${Columns} state=${state} />
      <${FullPanelHost} registry=${registry} />
      <${Footer} state=${state}><${PanelTray} registry=${registry} /><//>
      <${FloatingPanelHost} registry=${registry} />
      <${ContextMenuHost} />
      ${children}
    <//>
  `
}
