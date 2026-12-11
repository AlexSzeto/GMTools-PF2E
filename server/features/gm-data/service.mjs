/**
 * GM data service: the GM's own server-side state (which campaign to load,
 * favorite documents and the open layout).
 */

import { validateGmDataProperty } from './sanitizer.mjs'

/** A GM data value that does not match the schema (HTTP 400). */
export class GmDataValidationError extends Error {
  constructor(message) {
    super(message)
    this.status = 400
  }
}

/**
 * @param {{ repository: ReturnType<import('./repository.mjs').createGmDataRepository> }} deps
 */
export function createGmDataService({ repository }) {
  /** @returns {Object} Current GM data */
  function get() {
    return repository.load()
  }

  /** @returns {string} Id of the campaign folder to load */
  function getCampaignId() {
    return repository.load().campaign
  }

  /**
   * Write the file on first run so the GM has a file to edit by hand.
   * @returns {Object} The GM data as stored
   */
  function ensureSaved() {
    return repository.save(repository.load())
  }

  /**
   * Replace one top-level property and persist.
   * @param {string} property
   * @param {*} value
   * @returns {Object} Updated GM data
   */
  function setProperty(property, value) {
    const data = repository.load()
    data[property] = value
    return repository.save(data)
  }

  /** @returns {{ columns: Array, panels: Array }} The saved workspace layout */
  function getLayout() {
    return repository.load().layout
  }

  /**
   * Validate and store the workspace layout.
   * @param {*} layout
   * @returns {Object} The stored layout
   * @throws {GmDataValidationError} When the layout does not match the schema
   */
  function setLayout(layout) {
    const { valid, errors } = validateGmDataProperty('layout', layout)
    if (!valid) {
      const detail = errors
        .map((e) => `${e.instancePath || 'layout'} ${e.message}`)
        .join('; ')
      throw new GmDataValidationError(`Invalid layout: ${detail}`)
    }
    return setProperty('layout', layout).layout
  }

  /** @returns {string[]} Paths of the GM's favorite documents */
  function getFavorites() {
    return repository.load().favorites
  }

  /**
   * Validate and store the favorite document paths.
   * @param {*} favorites
   * @returns {string[]} The stored favorites
   * @throws {GmDataValidationError} When the value is not an array of paths
   */
  function setFavorites(favorites) {
    const { valid, errors } = validateGmDataProperty('favorites', favorites)
    if (!valid) {
      const detail = errors
        .map((e) => `${e.instancePath || 'favorites'} ${e.message}`)
        .join('; ')
      throw new GmDataValidationError(`Invalid favorites: ${detail}`)
    }
    return setProperty('favorites', favorites).favorites
  }

  return {
    get,
    getCampaignId,
    ensureSaved,
    setProperty,
    getLayout,
    setLayout,
    getFavorites,
    setFavorites,
  }
}
