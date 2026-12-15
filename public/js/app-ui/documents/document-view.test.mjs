import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { documentsFor } from './index.mjs'
import { campaignImageSrc } from './document-renderers.mjs'
import { imageFileName } from './image-panel.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'

const DOC = [
  '---',
  'type: location',
  '---',
  '# Temple of Keroc',
  '',
  'The temple sits above the ruins.',
  '',
  '![Second floor](temple-second-floor.jpeg)',
  '',
  '```',
  'Read aloud:',
  '',
  'Dust drifts in the light.',
  '```',
  '',
  '![Outside](https://example.com/far.png)',
  '',
].join('\n')

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      const u = new URL(url, 'http://localhost')
      if (u.pathname === '/api/campaign/documents/content')
        return new Response(DOC, { status: 200 })
      return new Response('{}', { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('campaignImageSrc', () => {
  test('relative paths resolve to the campaign images folder', () => {
    expect(campaignImageSrc('portrait-iga.jpg')).toBe(
      '/campaign-media/portrait-iga.jpg',
    )
    expect(campaignImageSrc('./maps/keep.png')).toBe(
      '/campaign-media/maps/keep.png',
    )
    expect(campaignImageSrc('../images/keep.png')).toBe(
      '/campaign-media/keep.png',
    )
    expect(campaignImageSrc('my map.png')).toBe('/campaign-media/my%20map.png')
    expect(campaignImageSrc('my%20map.png')).toBe(
      '/campaign-media/my%20map.png',
    )
    expect(campaignImageSrc('/campaign-media/a.png')).toBe(
      '/campaign-media/a.png',
    )
  })

  test('external images are not campaign images', () => {
    expect(campaignImageSrc('https://example.com/a.png')).toBe(null)
    expect(campaignImageSrc('//example.com/a.png')).toBe(null)
    expect(campaignImageSrc('data:image/png;base64,AAAA')).toBe(null)
    expect(campaignImageSrc('')).toBe(null)
  })

  test('imageFileName decodes the last segment', () => {
    expect(imageFileName('/campaign-media/maps/my%20map.png')).toBe(
      'my map.png',
    )
  })
})

describe('document view', () => {
  async function open() {
    const app = createWorkspace({ extensions: [documentsFor] })
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    app.state.openColumn(
      { kind: 'document', path: 'temple.md' },
      { title: 'Temple' },
    )
    await view.findByText('Temple of Keroc')
    return { ...app, view }
  }

  test('renders snippets formatted, hides front matter and counts words', async () => {
    const { state, view } = await open()
    const heading = view.getByText('Temple of Keroc')
    expect(heading.tagName).toBe('H1')
    expect(view.queryByText(/type: location/)).toBe(null)
    const snippets = document.querySelectorAll('[data-snippet]')
    expect(snippets).toHaveLength(5)
    expect(snippets[3].textContent).toContain('Dust drifts in the light.')
    await waitFor(() => expect(state.wordCount.value).toBe(19))
  })

  test('campaign images render inline from /campaign-media/, external ones as links', async () => {
    const { view } = await open()
    const image = view.getByAltText('Second floor')
    expect(image.getAttribute('src')).toBe(
      '/campaign-media/temple-second-floor.jpeg',
    )
    const link = view.getByText('Outside')
    expect(link.tagName).toBe('A')
    expect(document.querySelectorAll('img')).toHaveLength(1)
  })

  test('clicking a campaign image opens the image preview modal', async () => {
    const { registry, view } = await open()
    fireEvent.click(view.getByAltText('Second floor'))
    await waitFor(() =>
      expect(registry.open.value.map((p) => p.id)).toEqual(['image-preview']),
    )
    expect(registry.open.value[0].props).toEqual({
      path: 'temple-second-floor.jpeg',
      title: 'Second floor',
    })
    const preview = document
      .querySelector('[data-modal-panel="image-preview"]')
      .closest('[role="dialog"]')
    expect(preview.textContent).toContain('Second floor')
    expect(preview.querySelector('img').getAttribute('src')).toBe(
      '/campaign-media/temple-second-floor.jpeg',
    )
  })
})

describe('fenced blocks in documents', () => {
  test('are a plain block, with no header or copy button, that wraps long lines', async () => {
    const { Markdown } =
      await import('../../custom-ui/layout/markdown/markdown.mjs')
    const { documentRenderers } = await import('./document-renderers.mjs')
    const long = 'A serene, ancient woodland bathed in ethereal light. '.repeat(
      8,
    )
    render(
      html`<${Markdown}
        content=${`Read aloud:\n\n\`\`\`\n${long}\n\`\`\`\n`}
        renderers=${documentRenderers()}
      />`,
    )
    const wrapper = document.querySelector('[data-wrapped-code]')
    expect(wrapper).toBeTruthy()
    expect(wrapper.tagName).toBe('PRE')
    const code = wrapper.querySelector('code')
    expect(code.textContent).toContain('ancient woodland')
    expect(getComputedStyle(code).whiteSpace).toBe('pre-wrap')
    expect(document.querySelector('.markdown-code-lang')).toBeNull()
    expect(document.querySelector('button')).toBeNull()
  })
})
