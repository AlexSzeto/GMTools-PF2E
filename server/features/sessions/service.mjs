/**
 * Campaign sessions: kept in the campaign's data.json under `sessions`, each
 * `{ id, name, favorites }`. The editor's current session is `session` in
 * gm-data.json. Favorites belong to a session, so anything favorited goes to
 * the current one.
 *
 * The sessions are in play order: the GM adds, renames, reorders, removes
 * and switches between them. The first use makes one session, moving in
 * the favorites gm-data.json held before sessions existed.
 */
import crypto from 'crypto'
import { log } from '../../core/logger.mjs'
import { createCampaignDataFile } from '../campaign/data-file.mjs'
import { checkFavorites, cleanSession, SessionError } from './sanitizer.mjs'

/** The name the first session gets. */
export const FIRST_SESSION_NAME = 'Session 1'

/**
 * @param {{
 *   campaign: { getFolder: () => string },
 *   gmData: { get: () => object, setProperty: (key: string, value: any) => object },
 *   makeId?: () => string,
 *   onRemoved?: (id: string) => void,
 * }} deps - `onRemoved` runs after a session is deleted (its layouts go too)
 */
export function createSessionService({
  campaign,
  gmData,
  makeId = () => `session-${crypto.randomUUID()}`,
  onRemoved = () => {},
}) {
  const dataFile = createCampaignDataFile(campaign, 'sessions')

  /** The sessions in data.json that have an id. */
  function sessionsOf(data) {
    return (Array.isArray(data.sessions) ? data.sessions : [])
      .map(cleanSession)
      .filter(Boolean)
  }

  /** The current session among `sessions`: gm-data's choice, else the first. */
  function pick(sessions) {
    const id = gmData.get().session
    return sessions.find((s) => s.id === id) ?? sessions[0] ?? null
  }

  /**
   * Makes the first session when the campaign has none, holding the
   * favorites gm-data.json kept before sessions, and makes it current.
   * @returns {object} The current session
   */
  function ensure() {
    const existing = pick(sessionsOf(dataFile.read().data))
    if (existing) return existing
    const file = dataFile.read({ forWrite: true })
    const sessions = sessionsOf(file.data)
    if (sessions.length > 0) return pick(sessions)
    const moved = gmData.get().favorites ?? []
    const session = { id: makeId(), name: FIRST_SESSION_NAME, favorites: moved }
    file.data.sessions = [
      ...(Array.isArray(file.data.sessions) ? file.data.sessions : []),
      session,
    ]
    dataFile.write(file)
    gmData.setProperty('session', session.id)
    if (moved.length > 0) gmData.setProperty('favorites', [])
    log(
      'sessions',
      'info',
      `Made the first campaign session, ${session.id}, with ${moved.length} favorite(s)`,
    )
    return session
  }

  /** @returns {{ id: string, name: string, favorites: string[] }} */
  function current() {
    const { id, name, favorites } = ensure()
    return { id, name, favorites }
  }

  /** @returns {string[]} The current session's favorite paths */
  function getFavorites() {
    return current().favorites
  }

  /**
   * Replaces the current session's favorites.
   * @param {*} favorites - Paths
   * @returns {string[]} The stored favorites
   */
  function setFavorites(favorites) {
    const next = checkFavorites(favorites)
    const { id } = ensure()
    const file = dataFile.read({ forWrite: true })
    const entry = (file.data.sessions ?? []).find((s) => s?.id === id)
    entry.favorites = next
    dataFile.write(file)
    return next
  }

  /** The sessions in play order as `{ id, name }`, and the current one's id. */
  function list() {
    const { id } = ensure()
    const sessions = sessionsOf(dataFile.read().data).map(({ id, name }) => ({
      id,
      name,
    }))
    return { sessions, current: id }
  }

  /**
   * Reads data.json for a change to its sessions, after making sure there is
   * a first one.
   */
  function editSessions(change) {
    ensure()
    const file = dataFile.read({ forWrite: true })
    const sessions = Array.isArray(file.data.sessions) ? file.data.sessions : []
    const result = change(sessions, file.data)
    dataFile.write(file)
    return result
  }

  function find(sessions, id) {
    const index = sessions.findIndex((s) => s?.id === id)
    if (index === -1) throw new SessionError('No such session', 404)
    return index
  }

  /** Adds a session at the end. @returns {{ id: string, name: string }} */
  function create({ name }) {
    ensure()
    const session = { id: makeId(), name: name.trim(), favorites: [] }
    editSessions((sessions, data) => {
      data.sessions = [...sessions, session]
    })
    return { id: session.id, name: session.name }
  }

  /** Renames a session. @returns {{ id: string, name: string }} */
  function rename(id, { name }) {
    return editSessions((sessions) => {
      const entry = sessions[find(sessions, id)]
      entry.name = name.trim()
      return { id, name: entry.name }
    })
  }

  /**
   * Deletes a session with its favorites. The last one cannot go. When it
   * was current, the next session (else the one before) becomes current.
   */
  function remove(id) {
    const { id: currentId } = ensure()
    const result = editSessions((sessions, data) => {
      const index = find(sessions, id)
      if (sessions.filter((s) => cleanSession(s)).length <= 1) {
        throw new SessionError('A campaign keeps at least one session', 400)
      }
      data.sessions = sessions.filter((_, i) => i !== index)
      if (id !== currentId) return null
      return (data.sessions[index] ?? data.sessions[index - 1]).id
    })
    if (result) gmData.setProperty('session', result)
    onRemoved(id)
    log('sessions', 'info', `Deleted session ${id}`)
    return list()
  }

  /** Puts the sessions in the order of `ids`, which names each once. */
  function reorder(ids) {
    editSessions((sessions, data) => {
      const known = sessions.filter((s) => cleanSession(s)).map((s) => s.id)
      const same =
        ids.length === known.length &&
        new Set(ids).size === ids.length &&
        ids.every((id) => known.includes(id))
      if (!same) {
        throw new SessionError('The order must name every session once', 400)
      }
      const byId = new Map(sessions.map((s) => [s?.id, s]))
      data.sessions = [
        ...ids.map((id) => byId.get(id)),
        // Entries without an id stay, at the end.
        ...sessions.filter((s) => !cleanSession(s)),
      ]
    })
    return list()
  }

  /** Makes `id` the current session. */
  function switchTo(id) {
    find(sessionsOf(dataFile.read().data), id)
    gmData.setProperty('session', id)
    return list()
  }

  return {
    current,
    getFavorites,
    setFavorites,
    list,
    create,
    rename,
    remove,
    reorder,
    switchTo,
  }
}
