/**
 * The filament palette (server/features/palette), read once per page: it
 * comes from config and does not change while the page is open.
 */

let loading = null

/**
 * `{ name, colors: [{ label, hex }] }`. A failed read is tried again next time.
 *
 * @param {typeof fetch} [fetchImpl]
 */
export function loadFilamentPalette(fetchImpl = fetch) {
  loading ??= (async () => {
    const res = await fetchImpl('/api/palette/filament')
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`)
    return { name: body.name ?? '', colors: body.colors ?? [] }
  })().catch((error) => {
    loading = null
    throw error
  })
  return loading
}

/** Forget the palette read so far (tests). */
export function forgetFilamentPalette() {
  loading = null
}
