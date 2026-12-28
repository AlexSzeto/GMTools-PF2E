/**
 * The party: the campaign's player characters and NPCs and the party level,
 * kept in `data.json` under `party`. Each member is tied to a homebrew (a
 * card) by its name; reading the party fills in the member's class, level
 * and numbers from that card, so the party never drifts from it. Saving
 * replaces the party and keeps every other key of `data.json`.
 */
import { createCampaignDataFile } from '../campaign/data-file.mjs'
import { sanitizeParty } from './sanitizer.mjs'
import {
  RESOLVED_FIELDS,
  memberIdFor,
  uniqueMemberName,
} from '../../../public/js/shared/party-format.mjs'
import { sameCardName } from '../../../public/js/shared/card-format.mjs'

/** The party when the campaign has none yet. */
export function emptyParty() {
  return { level: 1, members: [] }
}

const numberOr = (value) => (Number.isFinite(value) ? value : null)

/**
 * A member as the panel shows it: with its card's class, level, numbers and
 * description (its `body`).
 * A member with no card (made before members were tied to cards) keeps its
 * own numbers. Names are stored: a PC's follows its card's through
 * `cardRenamed`.
 *
 * @param {object} member
 * @param {object[]} cards - every card in the campaign
 */
export function resolveMember(member, cards) {
  if (!member.card) return member
  const card = cards.find((c) => sameCardName(c.name, member.card))
  if (!card) return { ...member, cardMissing: true }
  const { cardMissing, ...rest } = member
  return {
    ...rest,
    card: card.name,
    class: typeof card.class === 'string' ? card.class : '',
    level: numberOr(card.level),
    maxHp: numberOr(card.hp),
    ac: numberOr(card.ac),
    perception: numberOr(card.perception),
    fort: numberOr(card.saves?.fort),
    ref: numberOr(card.saves?.ref),
    will: numberOr(card.saves?.will),
    description: typeof card.body === 'string' ? card.body : '',
  }
}

/** A member as it is stored: a member with a card keeps no resolved field. */
function storedMember(member) {
  if (!member.card) {
    const { cardMissing, level, ...rest } = member
    return rest
  }
  const stored = { ...member }
  for (const field of RESOLVED_FIELDS) delete stored[field]
  return stored
}

/**
 * @param {{ campaign: { getFolder: () => string },
 *   cards?: { list: () => object[] } }} deps - `cards` is the card library;
 *   without it members are returned as stored
 */
export function createPartyService({ campaign, cards }) {
  const dataFile = createCampaignDataFile(campaign, 'party')

  const allCards = () => {
    try {
      return cards?.list() ?? null
    } catch {
      return null
    }
  }

  /** The party as stored, or an empty one at level 1. */
  function readStored() {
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
          ? party.members
              .filter(
                (member) =>
                  member &&
                  typeof member === 'object' &&
                  typeof member.name === 'string',
              )
              .map((member) => ({
                ...member,
                id: member.id ?? memberIdFor(member.name),
              }))
          : [],
      }
    }
  }

  /** The party, its members filled in from their cards. */
  function get() {
    const party = readStored()
    const list = allCards()
    if (!list) return party
    return {
      ...party,
      members: party.members.map((member) => resolveMember(member, list)),
    }
  }

  /** Writes the party (already sanitized) and returns it as `get` would. */
  function write(party) {
    const file = dataFile.read({ forWrite: true })
    const old = file.data.party
    const stored = { ...party, members: party.members.map(storedMember) }
    file.data.party =
      old && typeof old === 'object' && !Array.isArray(old)
        ? { ...old, ...stored }
        : stored
    dataFile.write(file)
    return get()
  }

  /**
   * Replace the party.
   * @param {*} body
   * @returns {{ level: number, members: object[] }} the party as saved
   */
  function save(body) {
    return write(sanitizeParty(body))
  }

  /**
   * A card was renamed: members tied to it follow, and a PC takes the new
   * name. Does nothing when no member is tied to it.
   */
  function cardRenamed(oldName, newName) {
    const party = readStored()
    let changed = false
    const members = party.members.map((member) => {
      if (!member.card || !sameCardName(member.card, oldName)) return member
      changed = true
      const others = party.members.filter((other) => other !== member)
      return {
        ...member,
        card: newName,
        name:
          member.kind === 'npc'
            ? member.name
            : uniqueMemberName(others, newName),
      }
    })
    if (changed) write(sanitizeParty({ ...party, members }))
  }

  /** A card was deleted: every member tied to it leaves the party. */
  function cardRemoved(name) {
    const party = readStored()
    const members = party.members.filter(
      (member) => !member.card || !sameCardName(member.card, name),
    )
    if (members.length !== party.members.length) {
      write(sanitizeParty({ ...party, members }))
    }
  }

  return { get, save, cardRenamed, cardRemoved }
}
