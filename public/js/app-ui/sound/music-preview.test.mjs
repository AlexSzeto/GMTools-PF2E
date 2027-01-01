import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/preact'
import { html } from 'htm/preact'
import { globalAudioPlayer } from '../../custom-ui/global-audio-player.mjs'
import { MusicPreview, formatPreviewTime } from './music-preview.mjs'
import { currentTheme, themes } from '../../custom-ui/theme.mjs'
// Registers the Parchment theme as themes.parchment.
import '../theme/parchment-theme.mjs'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('MusicPreview', () => {
  test('times read mm:ss with the minutes zero-padded', () => {
    expect(formatPreviewTime(0)).toBe('00:00')
    expect(formatPreviewTime(187.9)).toBe('03:07')
    expect(formatPreviewTime(NaN)).toBe('00:00')
  })

  test('shows the type and category at the top and the length when stopped', () => {
    const view = render(
      html`<${MusicPreview}
        url="/campaign-audio/duel.mp3"
        type="Music"
        category="Combat"
        name="Duel"
      />`,
    )
    expect(view.getByText('Music')).toBeTruthy()
    expect(view.getByText('Combat')).toBeTruthy()
    expect(
      view.container.querySelector('[data-preview-time]').textContent,
    ).toBe('00:00')
  })

  test('in Parchment, on the dark background, the type, category and time are white; Dark keeps its own colours', () => {
    const before = currentTheme.value
    const preview = () =>
      render(
        html`<${MusicPreview}
          url="/campaign-audio/duel.mp3"
          type="Music"
          category="Combat"
          name="Duel"
        />`,
      ).container
    try {
      currentTheme.value = themes.parchment
      const white = themes.parchment.colors.overImageText ?? '#ffffff'
      let root = preview()
      expect(getComputedStyle(root.querySelector('.type')).color).toBe(white)
      expect(getComputedStyle(root.querySelector('.category')).color).toBe(
        white,
      )
      expect(
        getComputedStyle(root.querySelector('[data-preview-time]')).color,
      ).toBe(white)
      // The timeline's fill is the buttons' light brown.
      const fill = (el) =>
        getComputedStyle(
          el.querySelector('[data-preview-timeline] > div > div'),
        ).backgroundColor
      expect(fill(root)).toBe(themes.parchment.colors.secondary.background)
      cleanup()
      currentTheme.value = themes.dark
      root = preview()
      expect(
        getComputedStyle(root.querySelector('[data-preview-time]')).color,
      ).toBe(themes.dark.colors.text.secondary)
      expect(fill(root)).toBe(themes.dark.colors.primary.background)
    } finally {
      currentTheme.value = before
    }
  })

  test('the time is right-aligned and the buttons sit 4px under the timeline', () => {
    const view = render(
      html`<${MusicPreview} url="/campaign-audio/duel.mp3" name="Duel" />`,
    )
    const time = view.container.querySelector('[data-preview-time]')
    expect(getComputedStyle(time).textAlign).toBe('right')
    const playback = getComputedStyle(view.container.querySelector('.playback'))
    const buttons = getComputedStyle(view.container.querySelector('.buttons'))
    // The row gap (2px) plus the buttons' top margin make 4px.
    expect(playback.gap).toBe('2px')
    expect(buttons.marginTop).toMatch(/^calc\(4px - 2px\)$|^2px$/)
  })

  test('the scrubber has its own row between the time and the buttons', () => {
    const view = render(
      html`<${MusicPreview} url="/campaign-audio/duel.mp3" name="Duel" />`,
    )
    const rows = [...view.container.querySelector('.playback').children].map(
      (row) =>
        row.hasAttribute('data-preview-time')
          ? 'time'
          : row.hasAttribute('data-preview-timeline')
            ? 'timeline'
            : row.className,
    )
    expect(rows).toEqual(['time', 'timeline', 'buttons'])
    expect(
      view.container.querySelector('[data-preview-timeline]').children.length,
    ).toBe(1)
  })

  test('play starts the track on the shared player with the loop choice', () => {
    const toggle = vi
      .spyOn(globalAudioPlayer, 'toggle')
      .mockImplementation(() => {})
    const view = render(
      html`<${MusicPreview} url="/campaign-audio/rain.ogg" name="Rain" />`,
    )
    fireEvent.click(view.getByRole('button', { name: 'loop Rain' }))
    fireEvent.click(view.getByRole('button', { name: 'play Rain' }))
    expect(toggle).toHaveBeenCalledWith(
      '/campaign-audio/rain.ogg',
      null,
      expect.any(Number),
      0,
      { loop: true },
    )
  })

  test('the loop button is pressed while looping is on', () => {
    const view = render(
      html`<${MusicPreview} url="/campaign-audio/rain.ogg" name="Rain" />`,
    )
    const loop = view.getByRole('button', { name: 'loop Rain' })
    expect(loop.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(loop)
    expect(loop.getAttribute('aria-pressed')).toBe('true')
  })

  test('children sit over the top right', () => {
    const view = render(
      html`<${MusicPreview} url="/a.mp3"
        ><button type="button">Favorite</button><//
      >`,
    )
    const overlay = view.getByText('Favorite').parentElement
    expect(overlay.className).toBe('overlay')
  })
})
