import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { NO_PROMPT_TEXT, PromptSection } from './media-prompt.mjs'
import { ImageDetailsModal } from './images/images-panel.mjs'
import { TrackDetailsModal } from './sound/track-details-modal.mjs'

afterEach(cleanup)

describe('PromptSection', () => {
  test('shows the prompt and copies it', async () => {
    const clipboard = { writeText: vi.fn(async () => {}) }
    const view = render(
      html`<${PromptSection}
        prompt="A misty tower at dawn"
        clipboard=${clipboard}
      />`,
    )
    expect(
      view.container.querySelector('[data-prompt-text]').textContent.trim(),
    ).toBe('A misty tower at dawn')
    const copy = view.getByRole('button', { name: 'Copy prompt' })
    expect(copy.disabled).toBe(false)
    fireEvent.click(copy)
    await waitFor(() =>
      expect(clipboard.writeText).toHaveBeenCalledWith('A misty tower at dawn'),
    )
  })

  test('with no prompt it says so and the copy button is disabled', () => {
    const view = render(html`<${PromptSection} prompt="" />`)
    expect(
      view.container.querySelector('[data-prompt-text]').textContent.trim(),
    ).toBe(NO_PROMPT_TEXT)
    expect(view.getByRole('button', { name: 'Copy prompt' }).disabled).toBe(
      true,
    )
  })
})

/** The order of the modal's parts: prompt above Delete. */
function promptBeforeDelete() {
  const prompt = document.querySelector('[data-media-prompt]')
  const remove = [...document.querySelectorAll('button')].find((b) =>
    /Delete$/.test(b.textContent.trim()),
  )
  return Boolean(
    prompt.compareDocumentPosition(remove) & Node.DOCUMENT_POSITION_FOLLOWING,
  )
}

describe('the properties modals', () => {
  test('Image properties show the prompt above Delete', () => {
    render(
      html`<${ImageDetailsModal}
        image=${{
          path: 'tower.png',
          label: 'Tower',
          subtype: 'location',
          tags: [],
          prompt: 'A misty tower',
        }}
        onClose=${() => {}}
      />`,
    )
    expect(
      document.querySelector('[data-prompt-text]').textContent.trim(),
    ).toBe('A misty tower')
    expect(promptBeforeDelete()).toBe(true)
  })

  test('Audio properties say when no prompt was recorded', () => {
    render(
      html`<${TrackDetailsModal}
        track=${{
          path: 'duel.mp3',
          label: 'Duel',
          kind: 'music',
          type: 'combat',
          tags: [],
          prompt: '',
        }}
        onClose=${() => {}}
      />`,
    )
    expect(
      document.querySelector('[data-prompt-text]').textContent.trim(),
    ).toBe(NO_PROMPT_TEXT)
    expect(promptBeforeDelete()).toBe(true)
  })
})
