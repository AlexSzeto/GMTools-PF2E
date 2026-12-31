// Built-in panels and link actions: Shortcuts, Settings, Statistics, document
// Edit details, Open and the favorite toggle.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { styled } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, H2 } from '../../custom-ui/themed-base.mjs'
import { isFavorite, toggleFavorite } from './favorites.mjs'
import { linkActions } from './link-actions.mjs'
import { panels } from './panel-registry.mjs'
import { TOP_MENU, menuEntriesInOrder } from './menu-layout.mjs'
import { Keys, ShortcutSettings } from './shortcut-settings.mjs'
import { menuShortcuts, registerShortcut, shortcuts } from './shortcuts.mjs'
import { useStore } from './store.mjs'
import { workspace } from './workspace-state.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { ImageGenerationSettings } from '../image-generation/generation-settings.mjs'
import { RulesSettings } from '../rules/rules-settings.mjs'
import { BackupSettings } from './backup-settings.mjs'
import { ThemeSettings } from '../theme/theme-settings.mjs'
import { DocumentDetailsModal } from '../documents/document-details.mjs'
import { CampaignsPanel } from './campaigns-panel.mjs'
import { SessionsPanel } from './sessions-panel.mjs'
import { LayoutsPanel } from './layouts-panel.mjs'

const Facts = styled('dl')`
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: ${() => currentTheme.value.spacing.small.gap}
    ${() => currentTheme.value.spacing.large.gap};
  dt {
    color: ${() => currentTheme.value.colors.text.secondary};
  }
  dd {
    word-break: break-all;
  }
`

/** Fetches JSON once; `{ data, error }` while loading both are null. */
function useJson(url) {
  const [result, setResult] = useState({ data: null, error: null })
  useEffect(() => {
    let live = true
    fetch(url)
      .then(async (res) => {
        const body = await res.json()
        if (!res.ok) throw new Error(body?.error ?? res.statusText)
        return body
      })
      .then((data) => live && setResult({ data, error: null }))
      .catch((error) => live && setResult({ data: null, error }))
    return () => {
      live = false
    }
  }, [url])
  return result
}

function FactList({ rows }) {
  return html`
    <${Facts}>
      ${rows.map(
        ([term, value]) =>
          html`<dt key=${`t-${term}`}>${term}</dt>
            <dd key=${`d-${term}`}>${value}</dd>`,
      )}
    <//>
  `
}

/**
 * A modal: every listed keyboard shortcut, then the combinations set in
 * Settings that open menu entries, in menu order.
 *
 * @param {{ state?: object }} props
 */
export function ShortcutsPanel({ state = workspace, layout = TOP_MENU }) {
  const list = useStore(shortcuts)
  const keys = useStore(menuShortcuts)
  const entries = useStore(state.menuEntries)
  const opened = menuEntriesInOrder(entries, layout)
    .filter((entry) => keys[entry.id])
    .map((entry) => ({ keys: keys[entry.id], description: entry.label }))
  const rows = [...list, ...opened]
  if (rows.length === 0) return html`<${Caption}>No shortcuts yet.<//>`
  return html`<${FactList}
    rows=${rows.map((s) => [html`<${Keys}>${s.keys}<//>`, s.description])}
  />`
}

// Each section of Settings and Statistics ends with the same space below it.
const Sections = styled('div')`
  & > section {
    margin-bottom: ${() => currentTheme.value.spacing.large.gap};
  }
  /* Settings' headings stand a little apart from the fields under them. */
  &[data-settings] > section > h2 {
    margin-bottom: ${() => currentTheme.value.spacing.medium.gap};
  }
`
Sections.className = 'sections'

/**
 * A modal: the settings to change: the image generation host and the
 * keyboard shortcuts that open menu entries.
 *
 * @param {{ state?: object }} props
 */
export function SettingsPanel({ state = workspace, page = 'workspace' }) {
  return html`<${Sections} data-settings>
    <section aria-labelledby="settings-appearance">
      <${H2} id="settings-appearance" style=${{ marginTop: 0 }}>Appearance<//>
      <${ThemeSettings} />
    </section>
    <section aria-labelledby="settings-image-generation">
      <${H2} id="settings-image-generation">Image Generation<//>
      <${ImageGenerationSettings} />
    </section>
    <section aria-labelledby="settings-shortcuts">
      <${H2} id="settings-shortcuts">Keyboard Shortcuts<//>
      <${ShortcutSettings} state=${state} page=${page} />
    </section>
  <//>`
}

/** A modal: where the campaign lives, the rules library and the backups. */
export function StatisticsPanel() {
  const { data, error } = useJson('/api/campaign/location')
  const session = useJson('/api/campaign/session')
  return html`<${Sections} data-statistics>
    <section aria-labelledby="statistics-campaign">
      <${H2} id="statistics-campaign" style=${{ marginTop: 0 }}>Campaign<//>
      ${error && html`<${ErrorPanel} error=${error} />`}
      ${!error && !data && html`<${Caption}>Loading…<//>`}
      ${
        data &&
        html`<${FactList}
            rows=${[
              ['Campaign', data.id],
              [
                'Campaign Session',
                session.data?.name ?? (session.error ? '—' : 'Loading…'),
              ],
              ['Campaign folder', data.folder],
              ['Campaigns root', data.campaignsRoot],
            ]}
          />
          <${Caption} style=${{ marginTop: '16px' }}>
            To load another campaign, click the campaign's name in the top menu;
            to change session, click the session's name in the footer. To keep
            campaigns elsewhere, set <code>campaignsRoot</code> in
            <code>server/config.json</code> and restart the server.
          <//>`
      }
    </section>
    <section aria-labelledby="statistics-rules">
      <${H2} id="statistics-rules">Rules Library<//>
      <${RulesSettings} />
    </section>
    <section aria-labelledby="statistics-backups">
      <${H2} id="statistics-backups">Backups<//>
      <${BackupSettings} />
    </section>
  <//>`
}

/**
 * Registers Shortcuts, Settings and Statistics, the modals both pages'
 * top bars open (Shortcuts, and System's Settings and Statistics).
 *
 * @param {{
 *   registry: object,
 *   state: object,
 *   page?: 'workspace'|'map-editor',
 *   layout?: readonly object[],
 * }} deps - The page's panel registry and menu state, which page it is
 *   (Keyboard Shortcuts opens its section), and its top bar's layout (the
 *   Shortcuts modal lists its menu shortcuts in that order).
 */
export function registerSystemPanels({
  registry,
  state,
  page = 'workspace',
  layout = TOP_MENU,
}) {
  registry.registerPanel({
    id: 'shortcuts',
    title: 'Shortcuts',
    kind: 'modal',
    width: '480px',
    icon: 'help-circle',
    menu: true,
    component: (props) =>
      html`<${ShortcutsPanel} state=${state} layout=${layout} ...${props} />`,
  })
  registry.registerPanel({
    id: 'settings',
    title: 'Settings',
    kind: 'modal',
    size: 'large',
    icon: 'slider',
    menu: true,
    component: (props) =>
      html`<${SettingsPanel} state=${state} page=${page} ...${props} />`,
  })
  registry.registerPanel({
    id: 'statistics',
    title: 'Statistics',
    kind: 'modal',
    size: 'large',
    icon: 'info-circle',
    menu: true,
    component: StatisticsPanel,
  })
}

/**
 * Registers the built-in panels, document actions and shortcuts.
 *
 * @param {{ state?: object, registry?: object, links?: object }} [deps]
 */
export function builtinsFor({
  state = workspace,
  registry = panels,
  links = linkActions,
} = {}) {
  registry.registerPanel({
    id: 'document-details',
    title: 'Edit Details',
    kind: 'modal',
    icon: 'edit',
    width: '480px',
    component: (props) =>
      html`<${DocumentDetailsModal} state=${state} ...${props} />`,
  })
  registerSystemPanels({ registry, state })
  // Opened by the campaign name in the top menu.
  registry.registerPanel({
    id: 'campaigns',
    title: 'Campaigns',
    kind: 'modal',
    width: '640px',
    icon: 'book',
    component: CampaignsPanel,
  })
  // Opened by the session's name in the footer.
  registry.registerPanel({
    id: 'sessions',
    title: 'Sessions',
    kind: 'modal',
    width: '560px',
    icon: 'calendar',
    component: SessionsPanel,
  })
  // Opened by the layout's name in the footer. A modal, because it changes
  // the layout around it.
  registry.registerPanel({
    id: 'layouts',
    title: 'Layouts',
    kind: 'modal',
    width: '600px',
    icon: 'layers',
    component: (props) =>
      html`<${LayoutsPanel} state=${state} registry=${registry} ...${props} />`,
  })
  links.registerLinkAction('document', {
    id: 'open-beside',
    label: 'Open',
    icon: 'link',
    run: (target) =>
      state.openColumn(target, {
        placement: 'beside',
        title: state.documentTitle(target.path),
      }),
  })
  links.registerLinkAction('document', {
    id: 'details',
    label: 'Edit Details',
    icon: 'edit',
    run: (target) =>
      registry.openPanel(
        'document-details',
        {
          path: target.path,
          title: `Edit Details: ${state.documentTitle(target.path)}`,
        },
        { key: target.path },
      ),
  })

  links.registerLinkAction('document', {
    id: 'favorite',
    label: (target) =>
      isFavorite(state, target.path)
        ? 'Remove from Favorites'
        : 'Add to Favorites',
    icon: 'heart',
    run: (target) => toggleFavorite(state, target.path),
  })

  registerShortcut({
    id: 'escape',
    keys: 'Escape',
    description: 'Close the context menu, or else the open dialog',
  })
  registerShortcut({
    id: 'right-click',
    keys: 'Right-click',
    description: 'List what you can do with a link',
  })
}
