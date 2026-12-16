/**
 * The party: the campaign's player characters and party level, kept in
 * `data.json` under `party`. Saving replaces the party and keeps every other
 * key of `data.json`.
 */
import { createCampaignDataFile } from '../campaign/data-file.mjs'
import { sanitizeParty } from './sanitizer.mjs'

/** The party when the campaign has none yet. */
export function emptyParty() {
  return { level: 1, members: [] }
}

/**
 * @param {{ campaign: { getFolder: () => string } }} deps
 */
export function createPartyService({ campaign }) {
  const dataFile = createCampaignDataFile(campaign, 'party')

  /** The party, or an empty one at level 1. */
  function get() {
    const { data } = dataFile.read()
    const party = data.party
    if (!party || typeof party !== 'object' || Array.isArray(party)) {
      return emptyParty()
    }
    try {
      return sanitizeParty(party)
    } catch {
      // A hand-edited party that no longer validates still shows what it can.
      return {
        level: Number.isInteger(party.level) ? party.level : 1,
        members: Array.isArray(party.members)
          ? party.members.filter(
              (member) =>
                member &&
                typeof member === 'object' &&
                typeof member.name === 'string',
            )
          : [],
      }
    }
  }

  /**
   * Replace the party.
   * @param {*} body
   * @returns {{ level: number, members: object[] }} the party as saved
   */
  function save(body) {
    const party = sanitizeParty(body)
    const file = dataFile.read({ forWrite: true })
    const old = file.data.party
    file.data.party =
      old && typeof old === 'object' && !Array.isArray(old)
        ? { ...old, ...party }
        : party
    dataFile.write(file)
    return party
  }

  return { get, save }
}
