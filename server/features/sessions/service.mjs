/**
 * Campaign sessions: kept in the campaign's data.json under `sessions`, each
 * `{ id, name, favorites }`. The editor's current session is `session` in
 * gm-data.json. Favorites belong to a session, so anything favorited goes to
 * the current one.
 *
 * Managing sessions comes later. Until then the first use makes one session,
 * moving in the favorites gm-data.json held before sessions existed.
 */
import crypto from 'crypto'
import { log } from '../../core/logger.mjs'
import { createCampaignDataFile } from '../campaign/data-file.mjs'
import { checkFavorites, cleanSession } from './sanitizer.mjs'

/** The name the first session gets, until sessions can be named. */
export const FIRST_SESSION_NAME = 'Session 1: The Ashfall'

/**
 * @param {{
 *   campaign: { getFolder: () => string },
 *   gmData: { get: () => object, setProperty: (key: string, value: any) => object },
 *   makeId?: () => string,
 * }} deps
 */
export function createSessionService({
  campaign,
  gmData,
  makeId = () => `session-${crypto.randomUUID()}`,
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

  return { current, getFavorites, setFavorites }
}
