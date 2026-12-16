// Built-in panels and link actions: Shortcuts, Settings, document Details,
// Open beside and the favorite toggle.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { styled } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, H2 } from '../../custom-ui/themed-base.mjs'
import { formatFileSize } from '../../custom-ui/util.mjs'
import { isFavorite, toggleFavorite } from './favorites.mjs'
import { linkActions } from './link-actions.mjs'
import { panels } from './panel-registry.mjs'
import { registerShortcut, shortcuts } from './shortcuts.mjs'
import { useStore } from './store.mjs'
import { workspace } from './workspace-state.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { ImageGenerationSettings } from '../image-generation/generation-settings.mjs'
import { RulesSettings } from '../rules/rules-settings.mjs'
import { BackupSettings } from './backup-settings.mjs'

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

const Keys = styled('kbd')`
  font-family: ${() => currentTheme.value.monotype.fontFamily};
  padding: 0 ${() => currentTheme.value.spacing.small.padding};
  border: 1px solid ${() => currentTheme.value.colors.border.secondary};
  border-radius: ${() => currentTheme.value.border.radius.small};
  white-space: nowrap;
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

/** Floating: path, size and last modified time of one document. */
export function DocumentDetailsPanel({ path }) {
  const { data, error } = useJson(
    `/api/campaign/documents/info?path=${encodeURIComponent(path)}`,
  )
  if (error) return html`<${ErrorPanel} error=${error} />`
  if (!data) return html`<${Caption}>Loading…<//>`
  return html`<${FactList}
    rows=${[
      ['Title', data.label],
      ['File', `docs/${data.path}`],
      ['Size', formatFileSize(data.size)],
      ['Modified', new Date(data.modified).toLocaleString()],
    ]}
  />`
}

/** Floating: every listed keyboard shortcut. */
export function ShortcutsPanel() {
  const list = useStore(shortcuts)
  if (list.length === 0) return html`<${Caption}>No shortcuts yet.<//>`
  return html`<${FactList}
    rows=${list.map((s) => [html`<${Keys}>${s.keys}<//>`, s.description])}
  />`
}

/** Full-sized: where the campaign lives and how to change it. */
export function SettingsPanel() {
  const { data, error } = useJson('/api/campaign/location')
  return html`
    <section aria-labelledby="settings-campaign">
      <${H2} id="settings-campaign" style=${{ marginTop: 0 }}>Campaign<//>
      ${error && html`<${ErrorPanel} error=${error} />`}
      ${!error && !data && html`<${Caption}>Loading…<//>`}
      ${
        data &&
        html`<${FactList}
            rows=${[
              ['Campaign', data.id],
              ['Campaign folder', data.folder],
              ['Campaigns root', data.campaignsRoot],
            ]}
          />
          <${Caption} style=${{ marginTop: '16px' }}>
            To load another campaign, change <code>campaign</code> in
            <code>server/database/gm-data.json</code>. To keep campaigns
            elsewhere, set <code>campaignsRoot</code> in
            <code>server/config.json</code> and restart the server.
          <//>`
      }
    </section>
    <section aria-labelledby="settings-image-generation">
      <${H2} id="settings-image-generation">Image generation<//>
      <${ImageGenerationSettings} />
    </section>
    <section aria-labelledby="settings-rules">
      <${H2} id="settings-rules">Rules library<//>
      <${RulesSettings} />
    </section>
    <section aria-labelledby="settings-backups">
      <${H2} id="settings-backups">Backups<//>
      <${BackupSettings} />
    </section>
  `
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
    title: 'Details',
    kind: 'floating',
    icon: 'file',
    component: DocumentDetailsPanel,
  })
  registry.registerPanel({
    id: 'shortcuts',
    title: 'Shortcuts',
    kind: 'floating',
    icon: 'help-circle',
    menu: true,
    component: ShortcutsPanel,
  })
  registry.registerPanel({
    id: 'settings',
    title: 'Settings',
    kind: 'full',
    icon: 'cog',
    menu: true,
    component: SettingsPanel,
  })

  links.registerLinkAction('document', {
    id: 'open-beside',
    label: 'Open beside',
    icon: 'link',
    run: (target) =>
      state.openColumn(target, {
        placement: 'beside',
        title: state.documentTitle(target.path),
      }),
  })
  links.registerLinkAction('document', {
    id: 'details',
    label: 'Details',
    icon: 'file',
    run: (target) =>
      registry.openPanel(
        'document-details',
        {
          path: target.path,
          title: `Details: ${state.documentTitle(target.path)}`,
        },
        { key: target.path },
      ),
  })

  links.registerLinkAction('document', {
    id: 'favorite',
    label: (target) =>
      isFavorite(state, target.path)
        ? 'Remove from favorites'
        : 'Add to favorites',
    icon: 'heart',
    run: (target) => toggleFavorite(state, target.path),
  })

  registerShortcut({
    id: 'escape',
    keys: 'Escape',
    description: 'Close the context menu, or else the full-sized panel',
  })
  registerShortcut({
    id: 'right-click',
    keys: 'Right-click',
    description: 'List what you can do with a link',
  })
}
