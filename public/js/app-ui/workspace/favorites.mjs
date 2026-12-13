// Favorite documents, kept in GM data.

/** The GM's favorite document paths. */
export async function fetchFavorites() {
  const res = await fetch('/api/gm-data/favorites')
  if (!res.ok) throw new Error(res.statusText)
  return res.json()
}

/**
 * Replaces the stored favorites.
 *
 * @param {string[]} favorites
 */
export async function saveFavorites(favorites) {
  const res = await fetch('/api/gm-data/favorites', {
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

/** Whether a document is a favorite. */
export function isFavorite(state, path) {
  return state.favorites.value.includes(path)
}

/**
 * Adds or removes a favorite. The list changes at once and goes back if the
 * save fails.
 *
 * @param {object} state - Workspace state
 * @param {string} path
 * @returns {Promise<boolean>} Whether the save worked
 */
export async function toggleFavorite(state, path) {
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
      `Could not ${adding ? 'add' : 'remove'} ${state.documentTitle(path)} ${
        adding ? 'to' : 'from'
      } favorites: ${error.message}`,
      { level: 'error' },
    )
    return false
  }
}
