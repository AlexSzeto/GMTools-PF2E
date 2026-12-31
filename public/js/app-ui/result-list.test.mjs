import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/preact'
import { html } from 'htm/preact'
import { RESULT_ROWS, ResultItem, ResultList } from './result-list.mjs'

afterEach(cleanup)

describe('result list', () => {
  test('each result is a button with an optional second line', () => {
    const chosen = vi.fn()
    const view = render(
      html`<${ResultList} label="Found">
        <${ResultItem} detail="Second line" onClick=${() => chosen('a')}>A<//>
        <${ResultItem} onClick=${() => chosen('b')}>B<//>
      <//>`,
    )
    const list = view.getByRole('list', { name: 'Found' })
    const buttons = list.querySelectorAll('button')
    expect(buttons).toHaveLength(2)
    expect(buttons[0].getAttribute('type')).toBe('button')
    expect(buttons[0].querySelector('small').textContent).toBe('Second line')
    expect(buttons[1].querySelector('small')).toBe(null)
    fireEvent.click(buttons[1])
    expect(chosen).toHaveBeenCalledWith('b')
  })

  test('the list stops at five rows and scrolls the rest', () => {
    expect(RESULT_ROWS).toBe(5)
    const view = render(
      html`<${ResultList} label="Found">
        ${Array.from(
          { length: 8 },
          (_, i) => html`<${ResultItem} key=${i} onClick=${() => {}}>${i}<//>`,
        )}
      <//>`,
    )
    const list = view.getByRole('list', { name: 'Found' })
    // happy-dom has no layout, so the height is the estimate before measuring.
    expect(list.style.maxHeight).toBe('17em')
  })

  test('keeps a 4px gap between the results and the scroll bar', () => {
    const view = render(
      html`<${ResultList} label="Found">
        <${ResultItem} onClick=${() => {}}>A<//>
      <//>`,
    )
    const style = getComputedStyle(view.getByRole('list', { name: 'Found' }))
    expect(style.overflowY).toBe('auto')
    expect(style.paddingRight).toBe('4px')
    expect(style.paddingLeft).toBe('0px')
  })
})
