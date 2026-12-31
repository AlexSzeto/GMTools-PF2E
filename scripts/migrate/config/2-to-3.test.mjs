import { describe, expect, test } from 'vitest'
import { defaultMenuShortcuts, migrate } from './2-to-3.mjs'

const defaults = {
  'document-search': 'Ctrl+Shift+F',
  'layer:tiles': 'Ctrl+Shift+1',
  'layer:props': 'Ctrl+Shift+2',
  'layer:labels': 'Ctrl+Shift+3',
}

describe('config 2 → 3', () => {
  test('adds the layer shortcuts beside the ones already set', () => {
    const config = { shortcuts: { menu: { rules: 'Ctrl+Alt+R' } } }
    expect(migrate(config, { defaults }).shortcuts.menu).toEqual({
      rules: 'Ctrl+Alt+R',
      'layer:tiles': 'Ctrl+Shift+1',
      'layer:props': 'Ctrl+Shift+2',
      'layer:labels': 'Ctrl+Shift+3',
    })
  })

  test('keeps a combination set by hand, and adds none another entry has', () => {
    const config = {
      shortcuts: {
        menu: { 'layer:tiles': 'Ctrl+Alt+T', images: 'Ctrl+Shift+2' },
      },
    }
    expect(migrate(config, { defaults }).shortcuts.menu).toEqual({
      'layer:tiles': 'Ctrl+Alt+T',
      images: 'Ctrl+Shift+2',
      'layer:labels': 'Ctrl+Shift+3',
    })
  })

  test('a config with no shortcuts gets them; a second run changes nothing', () => {
    const once = migrate({ serverPort: 3290 }, { defaults })
    expect(once.serverPort).toBe(3290)
    expect(Object.keys(once.shortcuts.menu)).toEqual([
      'layer:tiles',
      'layer:props',
      'layer:labels',
    ])
    expect(migrate(structuredClone(once), { defaults })).toEqual(once)
  })

  test('config.default.json holds the three defaults', () => {
    expect(defaultMenuShortcuts()).toMatchObject({
      'layer:tiles': 'Ctrl+Shift+1',
      'layer:props': 'Ctrl+Shift+2',
      'layer:labels': 'Ctrl+Shift+3',
    })
  })
})
