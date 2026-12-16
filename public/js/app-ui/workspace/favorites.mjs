// Favorites of the current campaign session: documents (by their docs path),
// images (`images/…`) and tracks (`audio/…`), kept in the campaign's data.

/** The current session's favorite paths. */
export async function fetchFavorites() {
  const res = await fetch('/api/campaign/session/favorites')
  if (!res.ok) throw new Error(res.statusText)
  return res.json()
}

/**
 * Replaces the stored favorites.
 *
 * @param {string[]} favorites
 */
export async function saveFavorites(favorites) {
  const res = await fetch('/api/campaign/session/favorites', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(favorites),
  })
  if (!res.ok) {
    const detail = await res.json().catch(() => ({}))
    throw new Error(detail.error ?? res.statusText)
  }
  return res.json()
}

/** Whether a path is a favorite of the current session. */
export function isFavorite(state, path) {
  return state.favorites.value.includes(path)
}

/**
 * Adds or removes a favorite. The list changes at once and goes back if the
 * save fails.
 *
 * @param {object} state - Workspace state
 * @param {string} path - A document path, `images/…` or `audio/…`
 * @param {string} [name] - What to call it in an error (a document's title
 *   by default)
 * @returns {Promise<boolean>} Whether the save worked
 */
export async function toggleFavorite(state, path, name) {
  const before = state.favorites.value
  const adding = !before.includes(path)
  const next = adding ? [...before, path] : before.filter((p) => p !== path)
  state.favorites.value = next
  try {
    await saveFavorites(next)
    return true
  } catch (error) {
    if (state.favorites.value === next) state.favorites.value = before
    state.notify(
      `Could not ${adding ? 'add' : 'remove'} ${name ?? state.documentTitle(path)} ${
        adding ? 'to' : 'from'
      } favorites: ${error.message}`,
      { level: 'error' },
    )
    return false
  }
}

/** The current campaign session, `{ id, name, favorites }`. */
export async function fetchSession() {
  const res = await fetch('/api/campaign/session')
  if (!res.ok) throw new Error(res.statusText)
  return res.json()
}
