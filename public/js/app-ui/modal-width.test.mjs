import { afterEach, beforeAll, afterAll, describe, expect, test } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { Modal } from '../custom-ui/overlays/modal.mjs'
import { setModalMinWidth } from '../custom-ui/overlays/modal-base.mjs'
import { showDialog, showTextPrompt } from '../custom-ui/overlays/dialog.mjs'
import { MODAL_MIN_WIDTH, applyModalMinWidth } from './modal-width.mjs'

beforeAll(() => applyModalMinWidth())
afterAll(() => setModalMinWidth(null))
afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
})

/** The min-width the stylesheet gives the dialog element. */
function minWidthOf(dialog) {
  const css = [...document.querySelectorAll('style')]
    .map((el) => el.textContent)
    .join('')
  const rule = [...dialog.classList]
    .map((name) => css.match(new RegExp(`\\.${name}\\{([^}]*)\\}`))?.[1])
    .find((body) => body?.includes('min-width'))
  return rule?.match(/min-width:([^;]*)/)?.[1]
}

const modal = (props) =>
  render(
    html`<${Modal} isOpen=${true} onClose=${() => {}} title="T" ...${props}>
      body
    <//>`,
  )

describe('modal minimum width', () => {
  test('is 560px or the window less its margins, whichever is smaller', () => {
    expect(MODAL_MIN_WIDTH).toBe('min(560px, calc(100vw - 32px))')
  })

  test('every Modal gets it, whatever width or size it asks for', () => {
    for (const props of [{}, { width: '400px' }, { size: 'small' }]) {
      modal(props)
      const dialog = document.querySelector('[role="dialog"]')
      expect(minWidthOf(dialog)).toBe(MODAL_MIN_WIDTH)
      cleanup()
    }
  })

  test('dialogs get it, and a larger own minimum keeps the larger', async () => {
    showDialog('Sure?', 'Delete')
    await waitFor(() => expect(document.body.textContent).toContain('Sure?'))
    const dialog = [...document.body.querySelectorAll('div')].find(
      (el) => minWidthOf(el) && el.textContent.includes('Sure?'),
    )
    expect(minWidthOf(dialog)).toBe(MODAL_MIN_WIDTH)
    document.body.innerHTML = ''

    showTextPrompt('Name', 'x')
    await waitFor(() => expect(document.body.textContent).toContain('Name'))
    const prompt = [...document.body.querySelectorAll('div')].find((el) =>
      minWidthOf(el)?.startsWith('max('),
    )
    expect(minWidthOf(prompt)).toBe(`max(400px, ${MODAL_MIN_WIDTH})`)
  })
})
