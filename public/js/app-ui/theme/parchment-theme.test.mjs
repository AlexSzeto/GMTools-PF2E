/**
 * The parchment theme sits beside light and dark with the light theme's
 * sizes, and Settings switches between the three.
 */
import { afterEach, describe, expect, test } from 'vitest'
import { cleanup, fireEvent, render, within } from '@testing-library/preact'
import { html } from 'htm/preact'
import { currentTheme, themes } from '../../custom-ui/theme.mjs'
import {
  HEADING_FONT_KEY,
  parchmentTheme,
  setParchmentHeadingFont,
  THEME_CHOICES,
} from './parchment-theme.mjs'
import { ThemeSettings } from './theme-settings.mjs'

const original = currentTheme.value

afterEach(() => {
  cleanup()
  currentTheme.value = original
  document.cookie = 'theme=; max-age=0; path=/'
})

/** Every leaf path of an object, as dotted strings. */
function paths(value, prefix = '') {
  if (value === null || typeof value !== 'object') return [prefix]
  return Object.entries(value).flatMap(([key, child]) =>
    paths(child, prefix ? `${prefix}.${key}` : key),
  )
}

const at = (object, path) =>
  path.split('.').reduce((value, key) => value?.[key], object)

describe('the parchment theme', () => {
  test('is registered beside light and dark', () => {
    expect(themes.parchment.name).toBe('parchment')
    expect(THEME_CHOICES.map((c) => c.value)).toEqual([
      'light',
      'dark',
      'parchment',
    ])
  })

  test('has every token the light theme has', () => {
    const missing = paths(themes.light).filter(
      (path) => at(parchmentTheme, path) === undefined,
    )
    expect(missing).toEqual([])
  })

  test('keeps the light theme sizes, so layouts do not move', () => {
    for (const key of ['spacing', 'border', 'controlSize', 'shadow']) {
      expect(parchmentTheme[key]).toEqual(themes.light[key])
    }
    expect(parchmentTheme.typography.fontSize).toEqual(
      themes.light.typography.fontSize,
    )
    expect(parchmentTheme.typography.fontWeight).toEqual(
      themes.light.typography.fontWeight,
    )
  })

  test('uses the old tools fonts, brown and the tiled parchment', () => {
    expect(parchmentTheme.typography.fontFamily).toMatch(/^"Barlow Condensed"/)
    expect(parchmentTheme.typography.headingFontFamily).toMatch(
      /^"Cormorant SC"/,
    )
    expect(parchmentTheme.colors.primary.background).toBe('#472c2c')
    expect(parchmentTheme.colors.background.pageImage).toContain(
      'parchment-background.jpg',
    )
  })
})

describe('the Theme setting', () => {
  test('picking Parchment switches the app and saves the choice', () => {
    currentTheme.value = themes.dark
    const view = render(html`<${ThemeSettings} />`)
    const field = view.container.querySelector('#settings-theme')
    expect(field.textContent).toContain('Dark')
    fireEvent.click(field)
    const popover = document.querySelector('[data-select-popover]')
    fireEvent.click(within(popover).getByRole('option', { name: 'Parchment' }))
    expect(currentTheme.value.name).toBe('parchment')
    expect(document.cookie).toContain('theme=parchment')
    expect(
      view.container.querySelector('#settings-theme').textContent,
    ).toContain('Parchment')
  })
})

describe('the temporary Heading Font setting', () => {
  afterEach(() => {
    setParchmentHeadingFont('"Cormorant SC"')
    localStorage.removeItem(HEADING_FONT_KEY)
  })

  test('shows only while Parchment is the theme', () => {
    currentTheme.value = themes.dark
    const view = render(html`<${ThemeSettings} />`)
    expect(view.container.querySelector('#settings-heading-font')).toBe(null)
    fireEvent.click(view.container.querySelector('#settings-theme'))
    const popover = document.querySelector('[data-select-popover]')
    fireEvent.click(within(popover).getByRole('option', { name: 'Parchment' }))
    expect(
      view.container.querySelector('#settings-heading-font').textContent,
    ).toContain('Cormorant SC Bold')
  })

  test('picking a font redraws Parchment headings in it and keeps it', () => {
    document.cookie = 'theme=parchment; path=/'
    currentTheme.value = themes.parchment
    const view = render(html`<${ThemeSettings} />`)
    fireEvent.click(view.container.querySelector('#settings-heading-font'))
    const popover = document.querySelector('[data-select-popover]')
    fireEvent.click(
      within(popover).getByRole('option', { name: 'Cinzel Black' }),
    )
    expect(currentTheme.value.typography.headingFontFamily).toMatch(
      /^"Cinzel",/,
    )
    expect(localStorage.getItem(HEADING_FONT_KEY)).toBe('"Cinzel"')
    expect(
      view.container.querySelector('#settings-heading-font').textContent,
    ).toContain('Cinzel Black')
  })

  test('an unknown font is ignored', () => {
    setParchmentHeadingFont('"Comic Sans"')
    expect(themes.parchment.typography.headingFontFamily).toMatch(
      /^"Cormorant SC",/,
    )
  })
})
