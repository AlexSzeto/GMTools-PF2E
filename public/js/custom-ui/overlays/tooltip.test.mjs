/**
 * TooltipProvider and touch input.
 *
 * A tap fires compatibility mouseenter, which would open a tooltip 600 ms
 * later that only closes on the next tap elsewhere. After touch input the
 * provider shows nothing, and a touch pointerdown closes any open or pending
 * tooltip. Mouse and pen hover still show tooltips.
 */
import { describe, test, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, cleanup, act } from '@testing-library/preact'
import { html } from 'htm/preact'
import { TooltipProvider, useTooltip } from './tooltip.mjs'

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
