/**
 * registerTheme and the optional theme tokens.
 *
 * A registered theme sits beside light and dark: setTheme can choose it, and
 * a saved cookie naming it switches to it when it registers. The optional
 * tokens (heading font and colour, page image, markdown quote, table head and
 * stripe, inline code) change the look only for a theme that sets them.
 */
import { afterEach, describe, expect, test } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/preact'
import { html } from 'htm/preact'
import { currentTheme, registerTheme, setTheme, themes } from './theme.mjs'
import { H1 } from './themed-base.mjs'
import { Markdown } from './layout/markdown/markdown.mjs'
import { Select } from './io/select.mjs'

const original = currentTheme.value

afterEach(() => {
  cleanup()
  currentTheme.value = original
  document.cookie = 'theme=; max-age=0; path=/'
  delete themes.sepia
})

const sepia = () => ({
  ...themes.light,
  typography: {
    ...themes.light.typography,
    headingFontFamily: 'Georgia, serif',
  },
  colors: {
    ...themes.light.colors,
    text: { ...themes.light.colors.text, heading: 'rgb(71, 44, 44)' },
    markdown: {
      quote: {
        background: 'rgb(245, 225, 191)',
        border: 'rgb(71, 44, 44)',
        text: 'rgb(71, 44, 44)',
        fontFamily: 'Palatino, serif',
      },
      tableHead: { background: 'rgb(71, 44, 44)', text: 'rgb(255, 255, 255)' },
      tableStripe: 'rgb(245, 230, 205)',
      code: { background: 'rgb(71, 44, 44)', text: 'rgb(255, 255, 255)' },
    },
  },
})

describe('registerTheme', () => {
  test('a registered theme can be chosen with setTheme and is saved', () => {
    registerTheme('sepia', sepia())
    setTheme('sepia')
    expect(currentTheme.value.name).toBe('sepia')
    expect(document.cookie).toContain('theme=sepia')
  })

  test('a saved cookie naming it switches to it when it registers', () => {
    document.cookie = 'theme=sepia; path=/'
    currentTheme.value = themes.dark
    registerTheme('sepia', sepia())
    expect(currentTheme.value.name).toBe('sepia')
  })

  test('without the cookie, registering leaves the current theme alone', () => {
    currentTheme.value = themes.dark
    registerTheme('sepia', sepia())
    expect(currentTheme.value.name).toBe('dark')
  })
})

describe('optional theme tokens', () => {
  const styleOf = (el) => getComputedStyle(el)

  test('headings take the heading font and colour when a theme sets them', () => {
    currentTheme.value = registerTheme('sepia', sepia())
    const { container } = render(html`<${H1}>Title<//>`)
    const h1 = container.querySelector('h1')
    expect(styleOf(h1).fontFamily).toBe('Georgia, serif')
    expect(styleOf(h1).color).toBe('rgb(71, 44, 44)')
  })

  test('without them headings keep the inherited font', () => {
    currentTheme.value = themes.light
    const { container } = render(html`<${H1}>Title<//>`)
    expect(styleOf(container.querySelector('h1')).fontFamily).not.toBe(
      'Georgia, serif',
    )
  })

  test('markdown quotes, table heads, stripes and inline code take the theme colours', () => {
    currentTheme.value = registerTheme('sepia', sepia())
    const { container } = render(
      html`<${Markdown}
        content=${'> said\n\n| a |\n| - |\n| 1 |\n| 2 |\n\nuse `x`'}
      />`,
    )
    const quote = container.querySelector('blockquote')
    expect(styleOf(quote).backgroundColor).toBe('rgb(245, 225, 191)')
    expect(styleOf(quote).fontFamily).toBe('Palatino, serif')
    const th = container.querySelector('th')
    expect(styleOf(th).backgroundColor).toBe('rgb(71, 44, 44)')
    expect(styleOf(th).color).toBe('rgb(255, 255, 255)')
    const [first, second] = container.querySelectorAll('tbody tr')
    expect(styleOf(first).backgroundColor).toBe('rgb(245, 230, 205)')
    expect(styleOf(second).backgroundColor).not.toBe('rgb(245, 230, 205)')
    const code = container.querySelector('p code')
    expect(styleOf(code).backgroundColor).toBe('rgb(71, 44, 44)')
  })

  test('the light theme keeps its quote rule and plain table head', () => {
    currentTheme.value = themes.light
    const { container } = render(
      html`<${Markdown} content=${'> said\n\n| a |\n| - |\n| 1 |'} />`,
    )
    const quote = container.querySelector('blockquote')
    expect(styleOf(quote).backgroundColor).not.toBe('rgb(245, 225, 191)')
    expect(styleOf(container.querySelector('th')).color).not.toBe(
      'rgb(255, 255, 255)',
    )
  })
})

describe('the chosen option of a Select', () => {
  const OPTIONS = [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Beta' },
  ]

  /** Opens a Select on Beta and returns the two option rows' text colours. */
  function optionColours() {
    const view = render(
      html`<${Select}
        id="pick"
        options=${OPTIONS}
        value="b"
        onChange=${() => {}}
      />`,
    )
    fireEvent.click(view.container.querySelector('#pick'))
    const rows = [
      ...document.querySelectorAll('[data-select-popover] [role=option]'),
    ]
    return rows.map((row) => [
      row.getAttribute('aria-selected'),
      getComputedStyle(row).color,
    ])
  }

  test('takes colors.select.selectedText when a theme sets it', () => {
    currentTheme.value = {
      ...themes.light,
      colors: { ...themes.light.colors, select: { selectedText: '#ffffff' } },
    }
    const [[, alpha], [selected, beta]] = optionColours()
    expect(selected).toBe('true')
    expect(beta).toMatch(/^(#ffffff|rgb\(255, 255, 255\))$/)
    expect(alpha).not.toBe(beta)
  })

  test('keeps the normal text colour without the token', () => {
    currentTheme.value = themes.light
    const [[, alpha], [, beta]] = optionColours()
    expect(beta).toBe(alpha)
  })
})
