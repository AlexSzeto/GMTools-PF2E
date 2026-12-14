import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/preact'
import { html } from 'htm/preact'
import { Checkbox } from './checkbox.mjs'

afterEach(cleanup)

describe('Checkbox', () => {
  test('clicking the label ticks the box', () => {
    const onChange = vi.fn((event) => event.target.checked)
    const view = render(
      html`<${Checkbox} label="Loop" checked=${false} onChange=${onChange} />`,
    )
    fireEvent.click(view.getByText('Loop'))
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange.mock.results[0].value).toBe(true)
  })

  test('a labeled box keeps a 12px gap to its label', () => {
    const view = render(html`<${Checkbox} label="Loop" />`)
    const row = view.getByText('Loop').closest('label')
    expect(getComputedStyle(row).gap).toBe('12px')
  })

  test('a text label inherits the surrounding font and can hold markup', () => {
    const onChange = vi.fn()
    const view = render(
      html`<div style="font-size: 21px">
        <${Checkbox}
          label=${html`<em>Find</em> the mask maker`}
          labelVariant="text"
          onChange=${onChange}
        />
      </div>`,
    )
    const text = view.getByText('Find').parentElement
    expect(getComputedStyle(text).fontSize).toBe('21px')
    fireEvent.click(view.getByText('Find'))
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  test('a button inside the label keeps its own click', () => {
    const onChange = vi.fn()
    const view = render(
      html`<${Checkbox}
        label=${html`See <button type="button">Keep</button>`}
        labelVariant="text"
        onChange=${onChange}
      />`,
    )
    fireEvent.click(view.getByText('Keep'))
    expect(onChange).not.toHaveBeenCalled()
  })
})
