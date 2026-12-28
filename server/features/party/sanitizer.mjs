/**
 * Party sanitizer: validates the party a request saves and brings it to one
 * shape (integer level, trimmed names, numbers as integers or null), keeping
 * any member field the schema does not know.
 */
import fs from 'fs'
import path from 'path'
import { RESOURCE_DIR } from '../../core/paths.mjs'
import { sanitize, validate } from '../../core/sanitizer.mjs'
import {
  MEMBER_NUMBERS,
  memberIdFor,
  memberNumber,
  sameMemberName,
} from '../../../public/js/shared/party-format.mjs'

export const partySchema = JSON.parse(
  fs.readFileSync(
    path.join(RESOURCE_DIR, 'schemas', 'party.schema.json'),
    'utf8',
  ),
)

/** A party that does not match the schema (HTTP 400), or 409 for a name used twice. */
export class PartyError extends Error {
  constructor(message, { status = 400, details = [] } = {}) {
    super(message)
    this.status = status
    this.details = details
  }
}

/**
 * Validate and normalize a party.
 *
 * @param {*} body
 * @returns {{ level: number, members: object[] }}
 * @throws {PartyError}
 */
export function sanitizeParty(body) {
  const party = JSON.parse(JSON.stringify(body ?? {}))
  // Numbers typed into a form arrive as strings; blanks mean "not set".
  if (typeof party.level === 'string' && memberNumber(party.level) !== null) {
    party.level = memberNumber(party.level)
  }
  if (Array.isArray(party.members)) {
    for (const member of party.members) {
      if (!member || typeof member !== 'object') continue
      for (const { key } of MEMBER_NUMBERS) {
        if (typeof member[key] === 'string') {
          member[key] = memberNumber(member[key])
        }
      }
    }
  }
  const { valid, errors } = validate(party, partySchema)
  if (!valid) {
    const detail = errors
      .map((e) => `${e.instancePath || 'party'} ${e.message}`)
      .join('; ')
    throw new PartyError(`Invalid party: ${detail}`, { details: errors })
  }
  sanitize(party, partySchema)
  party.members = party.members.map((member) => {
    const clean = {
      ...member,
      name: member.name.trim(),
      class: member.class.trim(),
      card: member.card.trim(),
    }
    return clean
  })
  // A member without an id (made before ids, or by hand) gets one from its
  // name, so it keeps the same one every time it is read.
  const ids = new Set()
  for (const member of party.members) {
    if (!member.id) continue
    if (ids.has(member.id)) {
      throw new PartyError(`Two party members have the id "${member.id}"`)
    }
    ids.add(member.id)
  }
  for (const member of party.members) {
    if (member.id) continue
    const base = memberIdFor(member.name)
    let id = base
    for (let n = 2; ids.has(id); n += 1) id = `${base}-${n}`
    member.id = id
    ids.add(id)
  }
  party.members.forEach((member, i) => {
    const twin = party.members.findIndex(
      (other, j) => j < i && sameMemberName(other.name, member.name),
    )
    if (twin !== -1) {
      throw new PartyError(
        `The party already has a character named "${party.members[twin].name}"`,
        { status: 409 },
      )
    }
  })
  return { ...party, level: party.level, members: party.members }
}
