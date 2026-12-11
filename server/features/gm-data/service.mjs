/**
 * GM data service: the GM's own server-side state (which campaign to load,
 * and later favorites and the open layout).
 */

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

  return { get, getCampaignId, ensureSaved, setProperty }
}
