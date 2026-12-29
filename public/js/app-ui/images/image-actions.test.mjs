import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/preact'
import { html } from 'htm/preact'
import { createLinkActions } from '../workspace/link-actions.mjs'
import { contextMenu } from '../workspace/context-menu.mjs'
import { IMAGE_DRAG_TYPE, endImageDrag } from './image-drag.mjs'
import { ImageActionsImg, imageActionProps } from './image-actions.mjs'

afterEach(() => {
  cleanup()
  contextMenu.value = null
  endImageDrag()
})

function model() {
  const links = createLinkActions({ state: {}, registry: {} })
  links.viewed = []
  links.registerViewer('image', (target, options) =>
    links.viewed.push([target, options]),
  )
  links.registerLinkAction('image', {
    id: 'view',
    label: 'View Full Size',
    icon: 'image',
    run: () => {},
  })
  links.registerLinkAction('image', {
    id: 'show-left',
    label: 'Show on the Left',
    icon: 'chevron-left',
    run: (target) => links.viewed.push(['left', target.path]),
  })
  return links
}

function image(props) {
  const view = render(
    html`<${ImageActionsImg}
      path="portraits/iga.png"
      src="/campaign-media/portraits/iga.png"
      label="Iga"
      ...${props}
    />`,
  )
  return view.container.querySelector('img')
}

describe('image actions', () => {
  test('a click views the image full size, titled with its label', () => {
    const links = model()
    fireEvent.click(image({ links }))
    expect(links.viewed).toEqual([
      [
        { kind: 'image', path: 'portraits/iga.png' },
        expect.objectContaining({ title: 'Iga' }),
      ],
    ])
  })

  test('onView replaces what a click does', () => {
    const links = model()
    const onView = vi.fn()
    fireEvent.click(image({ links, onView }))
    expect(onView).toHaveBeenCalled()
    expect(links.viewed).toEqual([])
  })

  test('a right-click lists the image actions, then the extra items', () => {
    const links = model()
    const extra = { id: 'remove', label: 'Remove Illustration', run: () => {} }
    fireEvent.contextMenu(image({ links, extraMenuItems: [extra] }))
    const items = contextMenu.value.items
    expect(items.map((item) => item.label)).toEqual([
      'View Full Size',
      'Show on the Left',
      'Remove Illustration',
    ])
    items[1].run()
    expect(links.viewed).toEqual([['left', 'portraits/iga.png']])
  })

  test('dragging it carries the image', () => {
    const data = new Map()
    const dataTransfer = {
      setData: (type, value) => data.set(type, value),
      effectAllowed: 'none',
    }
    const img = image({ links: model() })
    expect(img.getAttribute('draggable')).toBe('true')
    const event = new Event('dragstart', { bubbles: true })
    Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
    img.dispatchEvent(event)
    expect(JSON.parse(data.get(IMAGE_DRAG_TYPE))).toEqual(
      expect.objectContaining({ path: 'portraits/iga.png', label: 'Iga' }),
    )
    expect(data.get('text/plain')).toContain('portraits/iga.png')
  })

  test('an image outside the library gets no actions', () => {
    expect(imageActionProps('')).toEqual({})
    expect(imageActionProps(null)).toEqual({})
    const links = model()
    const img = image({ links, path: null })
    fireEvent.click(img)
    fireEvent.contextMenu(img)
    expect(links.viewed).toEqual([])
    expect(contextMenu.value).toBe(null)
    expect(img.hasAttribute('draggable')).toBe(false)
  })
})
