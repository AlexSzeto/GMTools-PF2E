import { describe, test, expect, afterEach } from 'vitest'
import { html } from 'htm/preact'
import { render, waitFor, cleanup, fireEvent } from '@testing-library/preact'
import { MapEditorPage } from './map-editor-page.mjs'

afterEach(cleanup)

const campaign = async () => ({ name: 'Shadow of Ashes' })

describe('MapEditorPage', () => {
  test('lists the campaign tiles with their footprint and owned count', async () => {
    const load = async () => [
      {
        id: 'a-trp-heavywall-v3-5',
        name: 'Heavy Wall A',
        category: 'Walls',
        set: 'TRP',
        width: 2,
        depth: 1,
        colors: ['#8c8c8c'],
        owned: 6,
      },
    ]
    const view = render(
      html`<${MapEditorPage} load=${load} loadCampaign=${campaign} />`,
    )
    await waitFor(() => view.getByText('Heavy Wall A'))
    const cells = [
      ...document.querySelectorAll('[data-tile="a-trp-heavywall-v3-5"] td'),
    ].map((td) => td.textContent.trim())
    expect(cells).toEqual(['Heavy Wall A', 'Walls', 'TRP', '2 × 1', '', '6'])
    expect(view.getByText('Shadow of Ashes')).toBeTruthy()
  })

  test('an empty library says how to start it', async () => {
    const view = render(
      html`<${MapEditorPage}
        load=${async () => []}
        loadCampaign=${campaign}
      />`,
    )
    await waitFor(() => view.getByText(/No tiles yet/))
    expect(view.getByText('Import Tiles')).toBeTruthy()
  })

  test('a failed load shows the error', async () => {
    const load = async () => {
      throw new Error('HTTP 500')
    }
    const view = render(
      html`<${MapEditorPage} load=${load} loadCampaign=${campaign} />`,
    )
    await waitFor(() => view.getByRole('alert'))
    expect(view.getByRole('alert').textContent).toMatch(/HTTP 500/)
  })

  test('the workspace top bar names the campaign and leads back to the workspace', async () => {
    let home = 0
    const goHome = () => (home += 1)
    const view = render(
      html`<${MapEditorPage}
        load=${async () => []}
        loadCampaign=${campaign}
        goHome=${goHome}
      />`,
    )
    const name = await waitFor(() =>
      view.getByRole('button', { name: /Shadow of Ashes/ }),
    )
    fireEvent.click(name)
    fireEvent.click(view.getByRole('button', { name: /Workspace/ }))
    expect(home).toBe(2)
  })
})
