import { describe, expect, test } from 'vitest'
import {
  entryPages,
  HARD_KEYS,
  hardKeyClash,
  shareAPage,
} from './shortcut-pages.mjs'
import { normalizeCombo } from './key-combo.mjs'

describe('shortcut pages', () => {
  test('a shared entry is on both pages, a map editor entry on its own, any other on the workspace', () => {
    expect(entryPages('panel:settings')).toEqual(['workspace', 'map-editor'])
    expect(entryPages('layer:tiles')).toEqual(['map-editor'])
    expect(entryPages('document-search')).toEqual(['workspace'])
    expect(shareAPage('document-search', 'rules')).toBe(true)
    expect(shareAPage('document-search', 'layer:tiles')).toBe(false)
    expect(shareAPage('panel:settings', 'layer:tiles')).toBe(true)
    expect(shareAPage('panel:settings', 'rules')).toBe(true)
  })

  test("a page's hard-coded keys clash only with its own entries", () => {
    expect(hardKeyClash('rules', 'Ctrl+Enter')).toMatchObject({
      page: 'workspace',
      keys: 'Ctrl+Enter',
    })
    expect(hardKeyClash('layer:tiles', 'Ctrl+Enter')).toBeNull()
    expect(hardKeyClash('layer:tiles', 'Ctrl+Z')).toMatchObject({
      page: 'map-editor',
      does: 'undo a map change',
    })
    expect(hardKeyClash('layer:tiles', 'Ctrl+Shift+O')).toMatchObject({
      page: 'map-editor',
      does: 'optimize the selected tiles',
    })
    expect(hardKeyClash('rules', 'Ctrl+Shift+O')).toBeNull()
    expect(hardKeyClash('layer:props', 'Ctrl+Shift+E')).toMatchObject({
      page: 'map-editor',
      does: 'wall the selected floor',
    })
    // Text fields' editing keys are on both pages.
    expect(hardKeyClash('rules', 'Ctrl+C')).toMatchObject({
      page: 'workspace',
    })
    expect(hardKeyClash('layer:props', 'Ctrl+V')).toMatchObject({
      page: 'map-editor',
    })
    // A shared entry meets both pages' keys.
    expect(hardKeyClash('panel:settings', 'Ctrl+Space')).toMatchObject({
      page: 'workspace',
    })
    expect(hardKeyClash('panel:settings', 'Ctrl+Y')).toMatchObject({
      page: 'workspace',
      does: 'redo in a text field',
    })
    expect(hardKeyClash('rules', 'Ctrl+Shift+F')).toBeNull()
  })

  test('every hard-coded key is in the one spelling and has Ctrl or Alt', () => {
    for (const keys of Object.values(HARD_KEYS)) {
      for (const { keys: combo, does } of keys) {
        expect(normalizeCombo(combo)).toBe(combo)
        expect(combo).toMatch(/^(Ctrl|Alt)\+/)
        expect(does).toBeTruthy()
      }
    }
  })
})
