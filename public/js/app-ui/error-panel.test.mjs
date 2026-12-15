import { afterEach, describe, expect, test } from 'vitest'
import { html } from 'htm/preact'
import { cleanup, render, screen } from '@testing-library/preact'
import { ErrorPanel, errorText } from './error-panel.mjs'

afterEach(cleanup)

describe('ErrorPanel', () => {
  test('shows a message string as an alert in the outlined panel', () => {
    const { container } = render(
      html`<${ErrorPanel} error="The campaign folder is missing" />`,
    )
    expect(screen.getByRole('alert').textContent).toContain(
      'The campaign folder is missing',
    )
    expect(container.querySelector('.styled-panel')).not.toBeNull()
  })

  test('shows the message of an Error', () => {
    render(html`<${ErrorPanel} error=${new Error('Not found')} />`)
    expect(screen.getByRole('alert').textContent).toContain('Not found')
  })

  test('renders nothing without an error', () => {
    const { container } = render(
      html`<div>
        <${ErrorPanel} error=${null} /><${ErrorPanel} error="" />
      </div>`,
    )
    expect(container.textContent).toBe('')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  test('errorText handles strings, errors and nothing', () => {
    expect(errorText('a')).toBe('a')
    expect(errorText(new Error('b'))).toBe('b')
    expect(errorText(undefined)).toBe('')
  })
})
