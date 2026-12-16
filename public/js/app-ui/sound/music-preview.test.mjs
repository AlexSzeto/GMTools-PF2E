import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/preact'
import { html } from 'htm/preact'
import { globalAudioPlayer } from '../../custom-ui/global-audio-player.mjs'
import { MusicPreview, formatPreviewTime } from './music-preview.mjs'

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
    fireEvent.click(view.getByRole('button', { name: 'Loop Rain' }))
    fireEvent.click(view.getByRole('button', { name: 'Play Rain' }))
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
    const loop = view.getByRole('button', { name: 'Loop Rain' })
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
