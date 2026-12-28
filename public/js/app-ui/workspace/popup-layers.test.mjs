import { afterEach, describe, expect, test, vi } from 'vitest'
import { popupDepth, pushPopupLayer } from './popup-layers.mjs'

let removers = []

function layer(name, { managed = true } = {}) {
  const element = document.createElement('div')
  element.dataset.name = name
  const button = document.createElement('button')
  document.body.append(element, button)
  const onClose = vi.fn()
  removers.push(
    pushPopupLayer({
      element: () => element,
      exempt: () => button,
      managed,
      onClose,
    }),
  )
  return { element, button, onClose }
}

const press = (target) =>
  target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))

afterEach(() => {
  for (const remove of removers) remove()
  removers = []
  document.body.innerHTML = ''
})

describe('popup layers', () => {
  test('a click in the top layer closes nothing', () => {
    const bottom = layer('panel')
    const top = layer('menu')
    press(top.element)
    expect(bottom.onClose).not.toHaveBeenCalled()
    expect(top.onClose).not.toHaveBeenCalled()
  })

  test('a click in a lower layer closes only the layers above it', () => {
    const bottom = layer('panel')
    const middle = layer('inner panel')
    const top = layer('menu')
    press(middle.element)
    expect(bottom.onClose).not.toHaveBeenCalled()
    expect(middle.onClose).not.toHaveBeenCalled()
    expect(top.onClose).toHaveBeenCalledWith('outside')
  })

  test('a click outside every layer closes them all', () => {
    const bottom = layer('panel')
    const top = layer('menu')
    press(document.body)
    expect(bottom.onClose).toHaveBeenCalledWith('outside')
    expect(top.onClose).toHaveBeenCalledWith('outside')
  })

  test("a layer's exempt element counts as inside it", () => {
    const bottom = layer('panel')
    const top = layer('inner panel')
    press(top.button)
    expect(top.onClose).not.toHaveBeenCalled()
    press(bottom.button)
    expect(bottom.onClose).not.toHaveBeenCalled()
    expect(top.onClose).toHaveBeenCalledTimes(1)
  })

  test('an unmanaged layer is never closed by the stack, but shields those below', () => {
    const bottom = layer('panel')
    const prompt = layer('number prompt', { managed: false })
    press(prompt.element)
    expect(bottom.onClose).not.toHaveBeenCalled()
    press(document.body)
    expect(prompt.onClose).not.toHaveBeenCalled()
    expect(bottom.onClose).toHaveBeenCalledTimes(1)
  })

  test('Escape closes the top managed layer only, and nothing under an unmanaged one', () => {
    const bottom = layer('panel')
    const top = layer('inner panel')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(top.onClose).toHaveBeenCalledWith('escape')
    expect(bottom.onClose).not.toHaveBeenCalled()
    removers.pop()()
    layer('menu', { managed: false })
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(bottom.onClose).not.toHaveBeenCalled()
  })

  test('the depth counts the open layers', () => {
    expect(popupDepth()).toBe(0)
    layer('panel')
    layer('menu')
    expect(popupDepth()).toBe(2)
    removers.pop()()
    expect(popupDepth()).toBe(1)
  })
})
