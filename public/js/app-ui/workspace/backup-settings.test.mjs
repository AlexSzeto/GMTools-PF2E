import { afterEach, describe, expect, test } from 'vitest'
import { cleanup, render } from '@testing-library/preact'
import { html } from 'htm/preact'
import { BackupSettings, lastBackupText } from './backup-settings.mjs'

afterEach(cleanup)

const show = (result) =>
  render(
    html`<${BackupSettings}
      load=${() =>
        result instanceof Error
          ? Promise.reject(result)
          : Promise.resolve(result)}
    />`,
  )

const RUN = {
  startedAt: '2026-12-15T03:17:00.000Z',
  finishedAt: '2026-12-15T03:17:05.000Z',
  created: false,
}

describe('Backups in Settings', () => {
  test('says where backups go and that none has run yet', async () => {
    const view = show({ path: '/mnt/ai/GMTools-PF2E/backups', last: null })
    expect(await view.findByText('No backup has run yet.')).toBeTruthy()
    expect(view.getByText('/mnt/ai/GMTools-PF2E/backups')).toBeTruthy()
    expect(view.queryByRole('alert')).toBeNull()
  })

  test('shows when the last backup ran and its snapshot', async () => {
    const last = { ...RUN, ok: true, snapshot: 'cc36135e60d6128e', error: null }
    const view = show({ path: '/b', last })
    const line = await view.findByText(lastBackupText(last))
    expect(line.textContent).toContain('snapshot cc36135e')
    expect(line.textContent).toContain(
      new Date(RUN.finishedAt).toLocaleString(),
    )
    expect(view.queryByRole('alert')).toBeNull()
  })

  test('a failed last run shows in an error panel', async () => {
    const last = {
      ...RUN,
      ok: false,
      snapshot: null,
      error: 'repository is locked',
    }
    const view = show({ path: '/b', last })
    const alert = await view.findByRole('alert')
    expect(alert.textContent).toContain('failed: repository is locked')
  })

  test('a status that cannot be read shows in an error panel', async () => {
    const view = show(new Error('Not Found'))
    expect((await view.findByRole('alert')).textContent).toContain('Not Found')
  })
})
