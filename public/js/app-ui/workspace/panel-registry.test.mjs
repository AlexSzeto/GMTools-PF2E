import { describe, expect, test } from 'vitest'
import { createPanelRegistry } from './panel-registry.mjs'
import { createWorkspaceState } from './workspace-state.mjs'

function setup() {
  const state = createWorkspaceState()
  const registry = createPanelRegistry({ state })
  registry.registerPanel({
    id: 'notes',
    title: 'Notes',
    kind: 'floating',
    component: () => null,
    menu: true,
    icon: 'edit',
  })
  registry.registerPanel({
    id: 'details',
    title: 'Details',
    kind: 'floating',
    component: () => null,
  })
  registry.registerPanel({
    id: 'settings',
    title: 'Settings',
    kind: 'full',
    component: () => null,
  })
  registry.registerPanel({
    id: 'library',
    title: 'Library',
    kind: 'full',
    component: () => null,
  })
  return { state, registry }
}

describe('panel registry', () => {
  test('menu panels become top menu entries that open them', () => {
    const { state, registry } = setup()
    expect(state.menuEntries.value.map((e) => e.label)).toEqual(['Notes'])
    state.menuEntries.value[0].onClick()
    expect(registry.open.value.map((p) => p.id)).toEqual(['notes'])
  })

  test('opening the same panel and key again brings back the one instance', () => {
    const { registry } = setup()
    const first = registry.openPanel(
      'details',
      { path: 'a.md' },
      { key: 'a.md' },
    )
    registry.openPanel('details', { path: 'b.md' }, { key: 'b.md' })
    registry.togglePin(first.instanceId)
    registry.minimizePanel(first.instanceId)
    const again = registry.openPanel(
      'details',
      { path: 'a.md' },
      { key: 'a.md' },
    )
    expect(again.instanceId).toBe(first.instanceId)
    expect(again.minimized).toBe(false)
    expect(registry.open.value).toHaveLength(2)
    expect(registry.open.value.at(-1).instanceId).toBe(first.instanceId)
  })

  test('only pinned panels can be minimized, and restore brings them back', () => {
    const { registry } = setup()
    const panel = registry.openPanel('notes')
    registry.minimizePanel(panel.instanceId)
    expect(registry.open.value[0].minimized).toBe(false)
    registry.togglePin(panel.instanceId)
    registry.minimizePanel(panel.instanceId)
    expect(registry.open.value[0]).toMatchObject({
      pinned: true,
      minimized: true,
    })
    registry.restorePanel(panel.instanceId)
    expect(registry.open.value[0].minimized).toBe(false)
  })

  test('an outside click closes unpinned floating panels only', () => {
    const { registry } = setup()
    const pinned = registry.openPanel('notes')
    registry.togglePin(pinned.instanceId)
    registry.openPanel('details', {}, { key: 'x' })
    registry.openPanel('settings')
    registry.dismissUnpinned()
    expect(registry.open.value.map((p) => p.id)).toEqual(['notes', 'settings'])
  })

  test('one full-sized panel at a time', () => {
    const { registry } = setup()
    registry.openPanel('settings')
    registry.openPanel('library')
    expect(registry.fullPanel().id).toBe('library')
    expect(registry.open.value.filter((p) => p.kind === 'full')).toHaveLength(1)
    registry.closePanel(registry.fullPanel().instanceId)
    expect(registry.fullPanel()).toBe(null)
  })

  test('a locked layout keeps its pinned floating panels and takes no new one; other panels open', () => {
    const { state, registry } = setup()
    const notes = registry.openPanel('notes')
    registry.togglePin(notes.instanceId)
    state.campaignLayout.value = { id: 'l1', name: 'Prep', locked: true }
    registry.closePanel(notes.instanceId)
    registry.togglePin(notes.instanceId)
    expect(registry.openPanel('details', {}, { key: 'x' })).toBe(null)
    expect(registry.open.value.map((p) => [p.id, p.pinned])).toEqual([
      ['notes', true],
    ])
    // Not part of the layout: a full-sized panel still opens.
    registry.openPanel('settings')
    expect(registry.open.value.map((p) => p.id)).toEqual(['notes', 'settings'])
    expect(state.latestNotification().level).toBe('warning')
  })

  test('opening an unknown panel notifies instead of throwing', () => {
    const { state, registry } = setup()
    expect(registry.openPanel('nope')).toBe(null)
    expect(state.latestNotification().level).toBe('error')
  })
})
