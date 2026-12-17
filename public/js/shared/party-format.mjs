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

/**
 * A party member made from a reference card: its name, class, HP, AC,
 * Perception and saves, linked to the card.
 *
 * @param {object} card
 */
export function memberFromCard(card) {
  const whole = (value) => (Number.isInteger(value) ? value : null)
  return {
    ...blankMember(),
    name: String(card?.name ?? '').trim(),
    class: String(card?.class ?? '').trim(),
    maxHp: whole(card?.hp),
    ac: whole(card?.ac),
    perception: whole(card?.perception),
    fort: whole(card?.saves?.fort),
    ref: whole(card?.saves?.ref),
    will: whole(card?.saves?.will),
    card: String(card?.name ?? '').trim(),
  }
}

/**
 * The party with a card's character added, or, when a member already has
 * that name, with that member linked to the card.
 */
export function addCardMember(party, card) {
  const member = memberFromCard(card)
  if (!member.name) return party
  const found = party.members.find((other) =>
    sameMemberName(other.name, member.name),
  )
  return {
    ...party,
    members: found
      ? party.members.map((other) =>
          other === found ? { ...other, card: member.card } : other,
        )
      : [...party.members, member],
  }
}
