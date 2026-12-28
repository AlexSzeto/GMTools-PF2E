// Fetch helpers for the campaign endpoints.
import { fetchFavorites, fetchSession } from './favorites.mjs'

async function failure(res) {
  let message = `${res.status} ${res.statusText}`
  try {
    const body = await res.json()
    if (body?.error) message = body.error
  } catch {
    // Keep the status line.
  }
  return new Error(message)
}

async function getJson(url) {
  const res = await fetch(url)
  if (!res.ok) throw await failure(res)
  return res.json()
}

/**
 * The layouts the current session can see and the open one:
 * `{ layouts: [{ id, name, global }], current }`.
 */
export function fetchLayouts() {
  return getJson('/api/campaign/layouts')
}

/** `{ id, name, description }` of the loaded campaign. */
export function fetchCampaign() {
  return getJson('/api/campaign')
}

/** Every campaign document as `{ path, label, type, aliases }`, in the GM's order. */
export function fetchDocuments() {
  return getJson('/api/campaign/documents')
}

/**
 * Stores the GM's order of the documents.
 *
 * @param {string[]} paths - Every document path, first to last
 * @returns {Promise<object[]>} The documents in their new order
 */
export async function saveDocumentOrder(paths) {
  const res = await fetch('/api/campaign/documents/order', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ paths }),
  })
  if (!res.ok) throw await failure(res)
  return res.json()
}

/** The raw markdown of one document. */
export async function fetchDocumentText(path) {
  const res = await fetch(
    `/api/campaign/documents/content?path=${encodeURIComponent(path)}`,
  )
  if (!res.ok) throw await failure(res)
  return res.text()
}

/**
 * The raw markdown of one document and its version tag (from the `ETag`
 * header), which a save sends back to show which copy it was edited from.
 *
 * @param {string} path
 * @returns {Promise<{ text: string, version: string|null }>}
 */
export async function fetchDocumentVersioned(path) {
  const res = await fetch(
    `/api/campaign/documents/content?path=${encodeURIComponent(path)}`,
    { cache: 'no-store' },
  )
  if (!res.ok) throw await failure(res)
  const etag = res.headers?.get?.('ETag') ?? null
  const version = etag ? etag.replace(/^W\//, '').replace(/"/g, '') : null
  return { text: await res.text(), version }
}

/**
 * Loads the campaign info and document list into a workspace state.
 * Failures become notifications rather than exceptions.
 *
 * @returns {Promise<boolean>} Whether the campaign loaded
 * @param {ReturnType<import('./workspace-state.mjs').createWorkspaceState>} state
 */
export async function loadCampaign(state) {
  try {
    const [info, docs] = await Promise.all([fetchCampaign(), fetchDocuments()])
    state.campaign.value = info
    state.documents.value = docs
    // Favorites and the session's name are a convenience: the campaign
    // still loads without them.
    const [favorites, session, layouts] = await Promise.all([
      fetchFavorites().catch(() => []),
      fetchSession().catch(() => null),
      fetchLayouts().catch(() => null),
    ])
    state.favorites.value = favorites
    state.campaignSession.value = session && {
      id: session.id,
      name: session.name,
    }
    state.campaignLayout.value =
      layouts?.layouts.find((l) => l.id === layouts.current) ?? null
    return true
  } catch (error) {
    state.notify(`Could not load the campaign: ${error.message}`, {
      level: 'error',
    })
    return false
  }
}
