import { describe, expect, test } from 'vitest'
import { comboFromEvent, comboProblem, normalizeCombo } from './key-combo.mjs'

describe('comboFromEvent', () => {
  test('spells a letter from its code, upper case, with Shift held', () => {
    expect(
      comboFromEvent({
        key: 'F',
        code: 'KeyF',
        ctrlKey: true,
        shiftKey: true,
      }),
    ).toBe('Ctrl+Shift+F')
  })

  test('keeps the letter when Alt changes the character it types', () => {
    expect(comboFromEvent({ key: 'ƒ', code: 'KeyF', altKey: true })).toBe(
      'Alt+F',
    )
  })

  test('spells digits, F-keys and named keys', () => {
    expect(comboFromEvent({ key: '!', code: 'Digit1', ctrlKey: true })).toBe(
      'Ctrl+1',
    )
    expect(comboFromEvent({ key: 'F2', code: 'F2', altKey: true })).toBe(
      'Alt+F2',
    )
    expect(comboFromEvent({ key: ' ', code: 'Space', ctrlKey: true })).toBe(
      'Ctrl+Space',
    )
  })

  test('makes nothing of a modifier alone or of the Command key', () => {
    expect(comboFromEvent({ key: 'Control', ctrlKey: true })).toBeNull()
    expect(comboFromEvent({ key: 'Shift', shiftKey: true })).toBeNull()
    expect(comboFromEvent({ key: 'f', code: 'KeyF', metaKey: true })).toBeNull()
  })
})

describe('normalizeCombo', () => {
  test('one spelling whatever the order or case', () => {
    expect(normalizeCombo('shift+ctrl+f')).toBe('Ctrl+Shift+F')
    expect(normalizeCombo('Control + Alt + f5')).toBe('Ctrl+Alt+F5')
  })

  test('null for no key, two keys or a modifier twice', () => {
    expect(normalizeCombo('Ctrl+Shift')).toBeNull()
    expect(normalizeCombo('Ctrl+F+G')).toBeNull()
    expect(normalizeCombo('Ctrl+Ctrl+F')).toBeNull()
    expect(normalizeCombo('')).toBeNull()
  })
})

describe('comboProblem', () => {
  test('a combination with Ctrl or Alt is fine', () => {
    expect(comboProblem('Ctrl+Shift+F')).toBeNull()
    expect(comboProblem('Alt+1')).toBeNull()
  })

  test('refuses one without Ctrl or Alt, which would fire while typing', () => {
    expect(comboProblem('Shift+F')).toBe(
      'Shift+F needs Ctrl or Alt, or it would fire while typing.',
    )
  })

  test('refuses what the browser keeps for itself', () => {
    expect(comboProblem('ctrl+t')).toBe(
      'The browser keeps Ctrl+T for itself, so the page never sees it.',
    )
  })

  test('refuses something that is not a combination', () => {
    expect(comboProblem('Ctrl+')).toBe('"Ctrl+" isn\'t a key combination.')
  })
})
