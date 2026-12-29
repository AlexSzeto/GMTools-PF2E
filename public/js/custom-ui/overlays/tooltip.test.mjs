/**
 * TooltipProvider and touch input.
 *
 * A tap fires compatibility mouseenter, which would open a tooltip 600 ms
 * later that only closes on the next tap elsewhere. After touch input the
 * provider shows nothing, and a touch pointerdown closes any open or pending
 * tooltip. Mouse and pen hover still show tooltips.
 */
import { describe, test, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, cleanup, act, fireEvent } from '@testing-library/preact'
import { useState } from 'preact/hooks'
import { html } from 'htm/preact'
import {
  TooltipProvider,
  useTooltip,
  useTooltipHandlers,
  tooltipHandlers,
} from './tooltip.mjs'
import { Button } from '../io/button.mjs'
import { Input } from '../io/input.mjs'
import { Pill } from '../io/pill.mjs'

let api = null
function Capture() {
  api = useTooltip()
  return null
}

function pointer(type, pointerType) {
  const event = new Event(type, { bubbles: true })
  Object.defineProperty(event, 'pointerType', { value: pointerType })
  act(() => {
    document.dispatchEvent(event)
  })
}

// The 600 ms show delay, then the one-frame measure pass that reveals the box.
function advance(ms) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

const box = () => document.getElementById('custom-ui-tooltip-box')

function showHi() {
  act(() => {
    api.show('Hi', 10, 10)
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  render(html`<${TooltipProvider}><${Capture} /></${TooltipProvider}>`)
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  api = null
})

describe('TooltipProvider touch handling', () => {
  test('shows nothing after a touch pointerdown', () => {
    pointer('pointerdown', 'touch')
    showHi()
    advance(700)
    expect(box()).toBeNull()
  })

  test('a mouse pointerover after touch brings tooltips back', () => {
    pointer('pointerdown', 'touch')
    pointer('pointerover', 'mouse')
    showHi()
    advance(700)
    expect(box()?.textContent).toContain('Hi')
  })

  test('a touch pointerdown closes an open tooltip', () => {
    showHi()
    advance(700)
    expect(box()?.textContent).toContain('Hi')
    pointer('pointerdown', 'touch')
    expect(box()).toBeNull()
  })

  test('a touch pointerdown cancels a pending tooltip', () => {
    showHi()
    advance(300)
    pointer('pointerdown', 'touch')
    advance(400)
    expect(box()).toBeNull()
  })

  test('a pen pointerover after touch brings tooltips back', () => {
    pointer('pointerdown', 'touch')
    pointer('pointerover', 'pen')
    showHi()
    advance(700)
    expect(box()?.textContent).toContain('Hi')
  })
})

describe('hover text instead of native title attributes', () => {
  function renderInProvider(vnode) {
    cleanup()
    return render(html`<${TooltipProvider}>${vnode}<//>`)
  }

  function hover(el) {
    act(() => {
      el.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }))
    })
    advance(700)
  }

  test('useTooltipHandlers shows its text on hover and hides on mouseleave', () => {
    function Hint() {
      const handlers = useTooltipHandlers('Drag to move')
      return html`<span data-testid="hint" ...${handlers}>⠿</span>`
    }
    const view = renderInProvider(html`<${Hint} />`)
    const hint = view.getByTestId('hint')
    expect(hint.hasAttribute('title')).toBe(false)
    hover(hint)
    expect(box()?.textContent).toContain('Drag to move')
    act(() => {
      hint.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }))
    })
    expect(box()).toBeNull()
  })

  test('tooltipHandlers is empty without a provider or without text', () => {
    expect(tooltipHandlers(null, 'Text')).toEqual({})
    expect(tooltipHandlers({ show() {}, hide() {} }, '')).toEqual({})
  })

  test('a Button title becomes its hover tooltip, not a native title', () => {
    const view = renderInProvider(
      html`<${Button} icon="copy" title="Copy log" onClick=${() => {}} />`,
    )
    const button = view.container.querySelector('button')
    expect(button.hasAttribute('title')).toBe(false)
    expect(button.getAttribute('aria-label')).toBe('Copy log')
    hover(button)
    expect(box()?.textContent).toContain('Copy log')
  })

  test('when a Button has both, its tooltip wins over its title', () => {
    const view = renderInProvider(
      html`<${Button} icon="copy" title="Old title" tooltip="Copy the log" />`,
    )
    const button = view.container.querySelector('button')
    hover(button)
    expect(box()?.textContent).toContain('Copy the log')
    expect(box()?.textContent).not.toContain('Old title')
  })

  test('a button with visible text gets no aria-label from its tooltip', () => {
    const view = renderInProvider(
      html`<${Button} tooltip="Saves the card">Save<//>`,
    )
    expect(
      view.container.querySelector('button').hasAttribute('aria-label'),
    ).toBe(false)
  })

  test("a field's buttonProps title becomes the embedded button's tooltip", () => {
    const view = renderInProvider(
      html`<${Input}
        value=""
        onInput=${() => {}}
        buttonProps=${{ icon: 'x', title: 'Clear search', onClick: () => {} }}
      />`,
    )
    const button = view.container.querySelector('button')
    expect(button.hasAttribute('title')).toBe(false)
    hover(button)
    expect(box()?.textContent).toContain('Clear search')
  })

  test("a Pill's dismiss button says Remove on hover, with no native title", () => {
    const view = renderInProvider(html`<${Pill} onDismiss=${() => {}}>tag<//>`)
    const dismiss = view.container.querySelector('[data-pill-dismiss]')
    expect(dismiss.hasAttribute('title')).toBe(false)
    hover(dismiss)
    expect(box()?.textContent).toContain('Remove')
  })
})

describe('TooltipProvider rich content', () => {
  test('a node with a fixed width and no frame draws inside the box at that width', () => {
    act(() => {
      api.show(html`<article data-preview>Fireball</article>`, 10, 10, null, {
        width: 200,
        bare: true,
      })
    })
    advance(600)
    advance(20)
    expect(box().querySelector('[data-preview]').textContent).toBe('Fireball')
    const style = getComputedStyle(box())
    expect(style.width).toBe('200px')
    expect(['', '0px']).toContain(style.paddingTop)
    expect(style.borderTopStyle).not.toBe('solid')
    expect(style.maxWidth).toBe('none')
  })

  test('text with no options keeps the padded, bordered box', () => {
    showHi()
    advance(600)
    advance(20)
    const style = getComputedStyle(box())
    expect(box().textContent).toBe('Hi')
    expect(['', '0px']).not.toContain(style.paddingTop)
    expect(style.borderTopStyle).toBe('solid')
    expect(style.maxWidth).toBe('300px')
  })
})

describe('a tooltip whose source goes away', () => {
  // Hovering an element: the provider records it from pointerover.
  function hover(el) {
    const event = new Event('pointerover', { bubbles: true })
    Object.defineProperty(event, 'pointerType', { value: 'mouse' })
    act(() => {
      el.dispatchEvent(event)
    })
  }

  function host() {
    const el = document.createElement('span')
    document.body.appendChild(el)
    return el
  }

  test('closes when the hovered element is removed, with no source passed', async () => {
    const el = host()
    hover(el)
    showHi()
    advance(700)
    expect(box()).not.toBeNull()
    el.remove()
    await act(async () => {})
    expect(box()).toBeNull()
  })

  test('never shows when its source is removed during the delay', async () => {
    const el = host()
    act(() => {
      api.show('Hi', 10, 10, el)
    })
    el.remove()
    await act(async () => {})
    advance(700)
    expect(box()).toBeNull()
  })

  test('closes when its source is hidden', async () => {
    const el = host()
    let shown = true
    el.checkVisibility = () => shown
    act(() => {
      api.show('Hi', 10, 10, el)
    })
    advance(700)
    expect(box()).not.toBeNull()
    shown = false
    el.style.display = 'none'
    await act(async () => {})
    expect(box()).toBeNull()
    el.remove()
  })

  test("a Button's tooltip closes when the Button unmounts", async () => {
    cleanup()
    let setOpen
    function Panel() {
      const [open, set] = useState(true)
      setOpen = set
      return open ? html`<${Button} icon="x" tooltip="close" />` : null
    }
    const { container } = render(
      html`<${TooltipProvider}><${Panel} /></${TooltipProvider}>`,
    )
    const button = container.querySelector('button')
    fireEvent.mouseEnter(button)
    advance(700)
    expect(box()?.textContent).toBe('close')
    act(() => setOpen(false))
    await act(async () => {})
    expect(box()).toBeNull()
  })
})
