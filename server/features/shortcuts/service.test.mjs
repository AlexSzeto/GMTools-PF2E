import { describe, expect, test } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createShortcutService, saveMenuShortcuts } from './service.mjs'

function service(menu = { 'document-search': 'Ctrl+Shift+F' }) {
  const saved = []
  return {
    saved,
    service: createShortcutService({
      shortcuts: { menu },
      save: (next) => saved.push(next),
    }),
  }
}

describe('shortcut service', () => {
  test('lists the configured shortcuts', () => {
    expect(service().service.list()).toEqual({
      menu: { 'document-search': 'Ctrl+Shift+F' },
    })
  })

  test('binds a combination in its one spelling and saves it', () => {
    const { service: s, saved } = service()
    expect(s.bind('rules', 'shift+ctrl+r').menu.rules).toBe('Ctrl+Shift+R')
    expect(saved).toEqual([
      { 'document-search': 'Ctrl+Shift+F', rules: 'Ctrl+Shift+R' },
    ])
  })

  test('rebinding an entry replaces its combination', () => {
    const { service: s } = service()
    expect(s.bind('document-search', 'Alt+F').menu).toEqual({
      'document-search': 'Alt+F',
    })
  })

  test('refuses a combination another entry has, naming it, and saves nothing', () => {
    const { service: s, saved } = service()
    expect(() => s.bind('rules', 'Ctrl+Shift+F')).toThrow(
      expect.objectContaining({
        status: 409,
        entry: 'document-search',
        keys: 'Ctrl+Shift+F',
      }),
    )
    expect(saved).toEqual([])
    expect(s.list().menu.rules).toBeUndefined()
  })

  test("refuses a combination one of the entry's pages keeps for a hard-coded key", () => {
    const { service: s, saved } = service()
    expect(() => s.bind('layer:tiles', 'ctrl+z')).toThrow(
      'Ctrl+Z is kept by the map editor: undo a map change.',
    )
    expect(() => s.bind('rules', 'Ctrl+Enter')).toThrow(
      expect.objectContaining({ status: 409 }),
    )
    expect(() => s.bind('panel:settings', 'Ctrl+Space')).toThrow(
      /kept by the workspace/,
    )
    // Ctrl+Enter is the workspace's only: a map editor entry may have it.
    expect(s.bind('layer:tiles', 'Ctrl+Enter').menu['layer:tiles']).toBe(
      'Ctrl+Enter',
    )
    expect(saved).toHaveLength(1)
  })

  test('a taken combination is refused only on a page both entries are on', () => {
    const { service: s } = service({
      'document-search': 'Ctrl+Shift+F',
      'layer:tiles': 'Ctrl+Shift+1',
    })
    // Different pages: both keep it, each opening its own.
    expect(s.bind('layer:props', 'Ctrl+Shift+F').menu).toMatchObject({
      'document-search': 'Ctrl+Shift+F',
      'layer:props': 'Ctrl+Shift+F',
    })
    // The same page: refused, naming the holder.
    expect(() => s.bind('export-image', 'Ctrl+Shift+1')).toThrow(
      expect.objectContaining({ status: 409, entry: 'layer:tiles' }),
    )
    // A shared entry is on both pages, so either page's holder refuses it.
    expect(() => s.bind('panel:settings', 'Ctrl+Shift+1')).toThrow(
      expect.objectContaining({ entry: 'layer:tiles' }),
    )
    expect(() => s.bind('panel:settings', 'Ctrl+Shift+F')).toThrow(
      expect.objectContaining({ entry: 'document-search' }),
    )
  })

  test('refuses a combination without Ctrl or Alt, or one the browser keeps', () => {
    const { service: s } = service()
    expect(() => s.bind('rules', 'Shift+R')).toThrow(
      expect.objectContaining({ status: 400 }),
    )
    expect(() => s.bind('rules', 'Ctrl+T')).toThrow(
      'The browser keeps Ctrl+T for itself, so the page never sees it.',
    )
  })

  test('refuses an entry id that is not one', () => {
    const { service: s } = service()
    expect(() => s.bind('../etc', 'Ctrl+1')).toThrow(
      expect.objectContaining({ status: 400 }),
    )
  })

  test('unbinding frees the combination for another entry', () => {
    const { service: s, saved } = service()
    expect(s.unbind('document-search').menu).toEqual({})
    expect(s.bind('rules', 'Ctrl+Shift+F').menu).toEqual({
      rules: 'Ctrl+Shift+F',
    })
    expect(saved).toHaveLength(2)
  })

  test('unbinding an entry with no shortcut saves nothing', () => {
    const { service: s, saved } = service()
    s.unbind('rules')
    expect(saved).toEqual([])
  })
})

describe('saveMenuShortcuts', () => {
  test('writes shortcuts.menu and keeps the rest of config.json', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shortcuts-'))
    const file = path.join(dir, 'config.json')
    fs.writeFileSync(
      file,
      JSON.stringify({ serverPort: 3290, shortcuts: { other: 1 } }),
    )
    saveMenuShortcuts({ rules: 'Alt+R' }, file)
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual({
      serverPort: 3290,
      shortcuts: { other: 1, menu: { rules: 'Alt+R' } },
    })
    fs.rmSync(dir, { recursive: true })
  })
})
