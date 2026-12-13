// Fetch helpers for the campaign endpoints.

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

/** `{ id, name, description }` of the loaded campaign. */
export function fetchCampaign() {
  return getJson('/api/campaign')
}

/** Every campaign document as `{ path, label }`, sorted by label. */
export function fetchDocuments() {
  return getJson('/api/campaign/documents')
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
    return true
  } catch (error) {
    state.notify(`Could not load the campaign: ${error.message}`, {
      level: 'error',
    })
    return false
  }
}
