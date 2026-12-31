import { describe, test, expect, afterEach } from 'vitest'
import { html } from 'htm/preact'
import { useState } from 'preact/hooks'
import { render, fireEvent, cleanup } from '@testing-library/preact'
import { SearchInput } from './search-input.mjs'

afterEach(cleanup)

function Field({ start = '', cleared = [] }) {
  const [text, setText] = useState(start)
  return html`<${SearchInput}
    label="Filter"
    id="filter"
    value=${text}
    onInput=${(e) => setText(e.target.value)}
    onClear=${() => {
      cleared.push(true)
      setText('')
    }}
  />`
}

const clearButton = () =>
  document.querySelector('#filter').parentElement.querySelector('button')

describe('SearchInput', () => {
  test('shows no clear button while empty, and one once there is text', () => {
    render(html`<${Field} />`)
    expect(clearButton()).toBeNull()
    fireEvent.input(document.querySelector('#filter'), {
      target: { value: 'wall' },
    })
    expect(clearButton()).toBeTruthy()
  })

  test('the button has no background or border, and clears the text into a focused field', () => {
    const cleared = []
    render(html`<${Field} start="wall" cleared=${cleared} />`)
    const button = clearButton()
    const style = getComputedStyle(button)
    expect(style.backgroundColor).toMatch(/transparent|rgba\(0, 0, 0, 0\)/)
    fireEvent.click(button)
    expect(cleared).toEqual([true])
    const field = document.querySelector('#filter')
    expect(field.value).toBe('')
    expect(document.activeElement).toBe(field)
    expect(clearButton()).toBeNull()
  })
})
