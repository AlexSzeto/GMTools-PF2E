import { describe, test, expect } from 'vitest'
import { scrollingList } from './scroll-list.mjs'
import { currentTheme } from '../custom-ui/theme.mjs'

describe('scrollingList', () => {
  test('scrolls up and down and keeps the small padding at the right', () => {
    const theme = currentTheme.value
    const rule = scrollingList(theme).replace(/\s+/g, ' ').trim()
    expect(rule).toBe(
      `overflow-y: auto; padding-right: ${theme.spacing.small.padding};`,
    )
    expect(theme.spacing.small.padding).toBe('4px')
  })
})
