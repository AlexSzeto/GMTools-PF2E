// The party's shape, shared by the server and the client: see docs/party.md.

/** A member's number fields, in the order the Party panel shows them. */
export const MEMBER_NUMBERS = [
  { key: 'maxHp', label: 'Max HP' },
  { key: 'ac', label: 'AC' },
  { key: 'perception', label: 'Perception', signed: true },
  { key: 'fort', label: 'Fort', signed: true },
  { key: 'ref', label: 'Ref', signed: true },
  { key: 'will', label: 'Will', signed: true },
]

/** The highest party level. */
export const MAX_PARTY_LEVEL = 20

/** A new party member with nothing filled in. */
export function blankMember() {
  return {
    name: '',
    class: '',
    maxHp: null,
    ac: null,
    perception: null,
    fort: null,
    ref: null,
    will: null,
    card: '',
  }
}

/** Whether two member names are the same, ignoring case and spaces at the ends. */
export function sameMemberName(a, b) {
  return (
    String(a ?? '')
      .trim()
      .toLowerCase() ===
    String(b ?? '')
      .trim()
      .toLowerCase()
  )
}

/** A number for a member field: an integer, or null when blank or not a number. */
export function memberNumber(value) {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  if (!/^[+-]?\d+$/.test(text)) return null
  return Number(text)
}

const signed = (n) => (n < 0 ? `${n}` : `+${n}`)

/** `Cleric · HP 40 · AC 18 · Per +9`, leaving out what is not filled in. */
export function memberSummary(member) {
  const parts = []
  if (member?.class) parts.push(member.class)
  if (Number.isInteger(member?.maxHp)) parts.push(`HP ${member.maxHp}`)
  if (Number.isInteger(member?.ac)) parts.push(`AC ${member.ac}`)
  if (Number.isInteger(member?.perception)) {
    parts.push(`Per ${signed(member.perception)}`)
  }
  return parts.join(' · ')
}
