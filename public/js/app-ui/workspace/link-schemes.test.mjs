import { afterEach, describe, expect, test } from 'vitest'
import {
  registerLinkScheme,
  schemeTarget,
  unregisterLinkScheme,
} from './link-schemes.mjs'

afterEach(() => unregisterLinkScheme('test'))

describe('link schemes', () => {
  test('a registered scheme names its target, decoded', () => {
    registerLinkScheme('test', (value) => ({ kind: 'thing', path: value }))
    expect(schemeTarget('test:Abyssal%20Hound')).toEqual({
      kind: 'thing',
      path: 'Abyssal Hound',
    })
    expect(schemeTarget(' TEST:Dagon ')).toEqual({
      kind: 'thing',
      path: 'Dagon',
    })
  })

  test('unknown schemes, plain paths and empty values name nothing', () => {
    registerLinkScheme('test', (value) => ({ kind: 'thing', path: value }))
    expect(schemeTarget('other:Dagon')).toBeNull()
    expect(schemeTarget('notes.md')).toBeNull()
    expect(schemeTarget('test:  ')).toBeNull()
    expect(schemeTarget(undefined)).toBeNull()
  })

  test('a scheme can refuse a value', () => {
    registerLinkScheme('test', () => null)
    expect(schemeTarget('test:x')).toBeNull()
  })
})
