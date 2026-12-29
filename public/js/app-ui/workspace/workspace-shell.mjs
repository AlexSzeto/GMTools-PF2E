// Workspace shell: top menu, file browser, columns and footer filling the window.
import { html } from 'htm/preact'
import { useEffect } from 'preact/hooks'
import { styled } from '../../custom-ui/goober-setup.mjs'
import { loadCampaign } from './campaign-api.mjs'
import { builtinsFor } from './builtins.mjs'
import { Columns, FloatingColumns } from './columns.mjs'
import { ContextMenuHost } from './context-menu.mjs'
import { FileBrowser } from './file-browser.mjs'
import { FloatingPanelHost } from './floating-panel-host.mjs'
import { Footer } from './footer.mjs'
import { FullPanelHost } from './full-panel-host.mjs'
import { ModalPanelHost } from './modal-panel-host.mjs'
import { NumberPromptHost } from './number-prompt.mjs'
import { createLinkActions, linkActions } from './link-actions.mjs'
import { PanelTray } from './panel-tray.mjs'
import { createSessionStore, sessionStore } from './session-store.mjs'
import { loadMenuShortcuts, runMenuShortcut } from './shortcuts.mjs'
import { createPanelRegistry, panels } from './panel-registry.mjs'
import { TopMenu } from './top-menu.mjs'
import { createWorkspaceState, workspace } from './workspace-state.mjs'

const Grid = styled('div')`
  position: relative;
  height: 100vh;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr) auto;
  grid-template-areas:
    'menu menu'
    'files columns'
    'footer footer';
  overflow: hidden;
`

/**
 * A separate workspace (state, panel registry, link model and session store
 * wired together, with the built-ins registered). The app uses the shared
 * module instances; tests use this.
 *
 * @param {{ now?: () => Date, builtins?: boolean, extensions?: Function[] }} [options]
 *   `extensions` are registration functions (like `builtinsFor`) called with
 *   `{ state, registry, links }`
 */
export function createWorkspace({
  now,
  builtins = true,
  extensions = [],
} = {}) {
  const state = createWorkspaceState({ now })
  const registry = createPanelRegistry({ state })
  const links = createLinkActions({ state, registry })
  if (builtins) builtinsFor({ state, registry, links })
  for (const extend of extensions) extend({ state, registry, links })
  const session = createSessionStore({ state, registry, links })
  return { state, registry, links, session }
}

/**
 * @param {{ state?: object, registry?: object, links?: object, session?: object, load?: boolean, children?: any }} props
 *   `state`, `registry`, `links` and `session` default to the app's. `load`
 *   fetches the campaign, restores the saved layout and starts saving changes
 *   (default true). `children` render inside the grid after the regions.
 */
export function WorkspaceShell({
  state = workspace,
  registry = panels,
  links = linkActions,
  session = sessionStore,
  load = true,
  children,
}) {
  useEffect(() => {
    if (!load) return
    let live = true
    loadCampaign(state).then(async (loaded) => {
      if (!live || !loaded) return
      await session.restore()
      if (live) session.start()
    })
    const flush = () => session.flush()
    window.addEventListener('beforeunload', flush)
    return () => {
      live = false
      session.stop()
      window.removeEventListener('beforeunload', flush)
    }
  }, [])
  // The shortcuts set in Settings open their menu entries from anywhere.
  useEffect(() => {
    if (load) loadMenuShortcuts()
    const onKeyDown = (event) => runMenuShortcut(event, state)
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [state])
  return html`
    <${Grid}>
      <${TopMenu} state=${state} registry=${registry} />
      <${FileBrowser} state=${state} links=${links} />
      <${Columns} state=${state} registry=${registry} links=${links} />
      <${FullPanelHost} registry=${registry} />
      <${Footer} state=${state} registry=${registry}
        ><${PanelTray} registry=${registry}
      /><//>
      <${FloatingColumns} state=${state} registry=${registry} links=${links} />
      <${FloatingPanelHost} registry=${registry} state=${state} />
      <${ModalPanelHost} registry=${registry} />
      <${ContextMenuHost} />
      <${NumberPromptHost} />
      ${children}
    <//>
  `
}
