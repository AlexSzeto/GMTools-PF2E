/**
 * Reference card library: the campaign's stat cards, kept in `data.json`
 * under `cards` in the old DM tools' shape. A card is named by its `name`;
 * names match case-insensitively. Saving keeps every other key of
 * `data.json` and every field of a card the request does not set.
 */
import { sameCardName } from '../../../public/js/shared/card-format.mjs'
import { CampaignPathError } from '../campaign/errors.mjs'
import { createCampaignDataFile } from '../campaign/data-file.mjs'
import { sanitizeCard } from './sanitizer.mjs'

/** A name from a request: a non-empty string, trimmed. */
function requireName(name) {
  if (typeof name !== 'string' || !name.trim()) {
    throw new CampaignPathError('A card name is required', 400)
  }
  return name.trim()
}

/**
 * @param {{ campaign: { getFolder: () => string } }} deps
 */
export function createCardLibraryService({ campaign }) {
  const dataFile = createCampaignDataFile(campaign, 'cards')

  /** The `cards` list of a data.json, or an empty one. */
  function cardsOf(data) {
    return Array.isArray(data.cards) ? data.cards : []
  }

  function isCard(entry) {
    return (
      entry &&
      typeof entry === 'object' &&
      typeof entry.name === 'string' &&
      entry.name.trim()
    )
  }

  /** Every card with a name, sorted by name. */
  function list() {
    const { data } = dataFile.read()
    return cardsOf(data)
      .filter(isCard)
      .map((card) => ({ ...card }))
      .sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
      )
  }

  /** One card by name. @throws {CampaignPathError} 404 when there is none */
  function get(name) {
    const wanted = requireName(name)
    const { data } = dataFile.read()
    const card = cardsOf(data).find(
      (entry) => isCard(entry) && sameCardName(entry.name, wanted),
    )
    if (!card) throw new CampaignPathError(`No card named "${wanted}"`, 404)
    return { ...card }
  }

  /**
   * Add a card or replace one. `originalName` is the card being changed
   * (its old name when renaming); without it the card is new, or replaces
   * the card that has its name.
   *
   * @param {*} body
   * @param {{ originalName?: string }} [options]
   * @returns {object} the card as saved
   */
  function save(body, { originalName } = {}) {
    const card = sanitizeCard(body)
    const file = dataFile.read({ forWrite: true })
    const cards = cardsOf(file.data).slice()
    const replacing =
      typeof originalName === 'string' && originalName.trim()
        ? originalName.trim()
        : card.name
    const index = cards.findIndex(
      (entry) => isCard(entry) && sameCardName(entry.name, replacing),
    )
    if (index === -1 && replacing !== card.name) {
      throw new CampaignPathError(`No card named "${replacing}"`, 404)
    }
    const taken = cards.findIndex(
      (entry, i) =>
        i !== index && isCard(entry) && sameCardName(entry.name, card.name),
    )
    if (taken !== -1) {
      throw new CampaignPathError(
        `There is already a card named "${cards[taken].name}"`,
        409,
      )
    }
    const saved = index === -1 ? card : { ...cards[index], ...card }
    for (const key of ['description', 'illustration', 'fullFrameImage']) {
      if (!(key in card)) delete saved[key]
    }
    if (index === -1) cards.push(saved)
    else cards[index] = saved
    file.data.cards = cards
    dataFile.write(file)
    return { ...saved }
  }

  /** Delete a card. @throws {CampaignPathError} 404 when there is none */
  function remove(name) {
    const wanted = requireName(name)
    const file = dataFile.read({ forWrite: true })
    const cards = cardsOf(file.data)
    const index = cards.findIndex(
      (entry) => isCard(entry) && sameCardName(entry.name, wanted),
    )
    if (index === -1) {
      throw new CampaignPathError(`No card named "${wanted}"`, 404)
    }
    file.data.cards = cards.filter((_, i) => i !== index)
    dataFile.write(file)
  }

  return { list, get, save, remove }
}
