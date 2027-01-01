// The Keyboard Shortcuts section of Settings: every top menu entry of both
// pages, in three collapsible sections (Shared, Workspace, Map Editor) in
// menu order, with the key combination that opens it; the page's own
// section is open at first. Set records the next
// combination pressed (Escape cancels) and saves it at once; Clear removes
// it. The server refuses a combination without Ctrl or Alt, one the browser
// keeps, and one another entry already has.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { styled } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { comboFromEvent } from '../../shared/key-combo.mjs'
import { CollapsibleSection } from '../collapsible-section.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import {
  MAP_EDITOR_ENTRIES,
  MAP_EDITOR_MENU,
} from '../map-editor/map-editor-menu.mjs'
import {
  SHARED_ENTRIES,
  TOP_MENU,
  layoutEntries,
  menuEntriesInOrder,
} from './menu-layout.mjs'
import { menuShortcuts } from './shortcuts.mjs'
import { useStore } from './store.mjs'
import { workspace } from './workspace-state.mjs'

/** A key combination as it is written on the keys ("Ctrl+Shift+F"). */
export const Keys = styled('kbd')`
  font-family: ${() => currentTheme.value.monotype.fontFamily};
  padding: 0 ${() => currentTheme.value.spacing.small.padding};
  border: 1px solid ${() => currentTheme.value.colors.border.secondary};
  border-radius: ${() => currentTheme.value.border.radius.small};
  white-space: nowrap;
`
Keys.className = 'keys'

// Entry name, its combination and its two buttons, one entry to a row.
const Rows = styled('div')`
  display: grid;
  grid-template-columns: minmax(0, 1fr) max-content max-content max-content;
  align-items: center;
  gap: ${() => currentTheme.value.spacing.small.gap}
    ${() => currentTheme.value.spacing.medium.gap};
  margin-bottom: ${() => currentTheme.value.spacing.medium.gap};
`
Rows.className = 'shortcut-rows'

const Hint = styled('span')`
  color: ${() => currentTheme.value.colors.text.secondary};
  font-size: ${() => currentTheme.value.typography.fontSize.small};
`
Hint.className = 'shortcut-hint'

/**
 * Saves or clears an entry's combination; resolves to the new map, or
 * rejects with the server's reason (`entry` names the holder of a taken one).
 *
 * @param {string} entry
 * @param {string | null} keys - null clears it
 */
export async function saveMenuShortcut(entry, keys) {
  const url = `/api/shortcuts/menu/${encodeURIComponent(entry)}`
  const res = await fetch(
    url,
    keys === null
      ? { method: 'DELETE' }
      : {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ keys }),
        },
  )
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw Object.assign(
      new Error(body.error ?? `Could not save the shortcut (${res.status})`),
      { entry: body.entry, keys: body.keys },
    )
  }
  return body.menu ?? {}
}

/** The pages, each with its top bar's layout and its own entries' list. */
const PAGES = Object.freeze({
  workspace: { title: 'Workspace', layout: TOP_MENU },
  'map-editor': { title: 'Map Editor', layout: MAP_EDITOR_MENU },
})

const isShared = (entry) => SHARED_ENTRIES.includes(entry.id)

/**
 * The three sections of Keyboard Shortcuts: Shared (Shortcuts, Settings,
 * Statistics), then the workspace's entries and the map editor's. The
 * current page's come from its registered menu entries (`own`); the other
 * page's from its static list.
 *
 * @param {'workspace'|'map-editor'} page
 * @param {{ id: string, label: string }[]} own - The page's menu entries,
 *   in menu order
 * @returns {{ id: string, title: string, entries: { id: string, label: string }[] }[]}
 */
export function shortcutSections(page, own) {
  const other = {
    workspace: MAP_EDITOR_ENTRIES,
    'map-editor': layoutEntries(TOP_MENU),
  }[page]
  const listOf = (id) =>
    (id === page ? own : other).filter((entry) => !isShared(entry))
  const shared = SHARED_ENTRIES.map((id) =>
    own.find((e) => e.id === id),
  ).filter(Boolean)
  return [
    { id: 'shared', title: 'Shared', entries: shared },
    ...Object.keys(PAGES).map((id) => ({
      id,
      title: PAGES[id].title,
      entries: listOf(id),
    })),
  ]
}

/**
 * @param {{ state?: object, page?: 'workspace'|'map-editor' }} props -
 *   The page's state whose menu entries are listed (defaults to the
 *   workspace's), and which page it is: its section opens first.
 */
export function ShortcutSettings({ state = workspace, page = 'workspace' }) {
  const own = menuEntriesInOrder(
    useStore(state.menuEntries),
    PAGES[page].layout,
  )
  const sections = shortcutSections(page, own)
  const entries = sections.flatMap((section) => section.entries)
  const [openIds, setOpenIds] = useState(() => new Set([page]))
  const keys = useStore(menuShortcuts)
  const [recording, setRecording] = useState(null)
  const [error, setError] = useState(null)
  const labelOf = (id) => entries.find((e) => e.id === id)?.label ?? id
  const toggle = (id) =>
    setOpenIds((open) => {
      const next = new Set(open)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const save = async (entry, combo) => {
    setError(null)
    try {
      menuShortcuts.value = await saveMenuShortcut(entry, combo)
    } catch (err) {
      setError(
        err.entry
          ? `${err.keys} already opens ${labelOf(err.entry)}. Clear it there first.`
          : err.message,
      )
    }
  }

  // While recording, the keys are this section's: nothing else (the menu
  // shortcuts, the modal's Escape) sees them.
  useEffect(() => {
    if (!recording) return
    const onKeyDown = (event) => {
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape' && !event.ctrlKey && !event.altKey) {
        setRecording(null)
        return
      }
      const combo = comboFromEvent(event)
      if (!combo) return
      setRecording(null)
      save(recording, combo)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [recording])

  const row = (entry) => html`
    <span key=${`${entry.id}:label`}>${entry.label}</span>
    <span key=${`${entry.id}:keys`} data-shortcut-for=${entry.id}>
      ${
        recording === entry.id
          ? html`<${Hint}>press keys…<//>`
          : keys[entry.id]
            ? html`<${Keys}>${keys[entry.id]}<//>`
            : html`<${Hint}>none<//>`
      }
    </span>
    <${Button}
      key=${`${entry.id}:set`}
      size="small"
      icon=${recording === entry.id ? 'x' : 'edit'}
      aria-label=${
        recording === entry.id ? `Cancel ${entry.label}` : `Set ${entry.label}`
      }
      onClick=${() => {
        setError(null)
        setRecording(recording === entry.id ? null : entry.id)
      }}
      >${recording === entry.id ? 'Cancel' : 'Set'}<//
    >
    <${Button}
      key=${`${entry.id}:clear`}
      size="small"
      icon="trash"
      aria-label=${`Clear ${entry.label}`}
      disabled=${!keys[entry.id] || recording === entry.id}
      onClick=${() => save(entry.id, null)}
      >Clear<//
    >
  `

  return html`<div data-shortcut-settings>
    ${sections.map(
      (section) =>
        html`<${CollapsibleSection}
          key=${section.id}
          heading=${section.title}
          open=${openIds.has(section.id)}
          onToggle=${() => toggle(section.id)}
          data-shortcut-section=${section.id}
        >
          ${
            section.entries.length
              ? html`<${Rows}>${section.entries.map(row)}<//>`
              : html`<${Hint}>none<//>`
          }
        <//>`,
    )}
    <${ErrorPanel} error=${error} />
    <${Caption}>
      A combination needs Ctrl or Alt. One combination opens one entry, and
      every browser on the network gets the same ones.
    <//>
  </div>`
}
