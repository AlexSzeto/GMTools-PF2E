// The party's shape, shared by the server and the client: see docs/party.md.
import { slugify } from './rules-format.mjs'

/** A member's number fields, in the order the Party panel shows them. */
export const MEMBER_NUMBERS = [
  { key: 'maxHp', label: 'Max HP' },
  { key: 'ac', label: 'AC' },
  { key: 'perception', label: 'Perception', signed: true },
  { key: 'fort', label: 'Fort', signed: true },
  { key: 'ref', label: 'Ref', signed: true },
  { key: 'will', label: 'Will', signed: true },
]

/** Party member kinds: player characters and the party's NPCs. */
export const MEMBER_KINDS = ['pc', 'npc']

/**
 * The fields the server fills in from a member's homebrew when it reads the
 * party; never stored for a member that has one.
 */
export const RESOLVED_FIELDS = [
  'class',
  'level',
  'maxHp',
  'ac',
  'perception',
  'fort',
  'ref',
  'will',
  'description',
  'cardMissing',
]

/** The id a member without one gets: `m-` and its name's slug. */
export function memberIdFor(name) {
  return `m-${slugify(name) || 'member'}`
}

let idCounter = 0

/** A fresh member id, for a member added in the panel. */
export function newMemberId() {
  idCounter += 1
  const random =
    globalThis.crypto?.randomUUID?.().slice(0, 8) ??
    Math.random().toString(36).slice(2, 10)
  return `m${Date.now().toString(36)}${idCounter}${random}`
}

/** `name`, or `name 2`, `name 3` … when the party already has it (case ignored). */
export function uniqueMemberName(members, name) {
  const taken = new Set(
    (members ?? []).map((member) =>
      String(member?.name ?? '')
        .trim()
        .toLowerCase(),
    ),
  )
  const base = String(name ?? '').trim()
  if (!taken.has(base.toLowerCase())) return base
  let n = 2
  while (taken.has(`${base} ${n}`.toLowerCase())) n += 1
  return `${base} ${n}`
}

/**
 * A new member tied to a homebrew. A PC is named after its homebrew; an NPC
 * starts with the homebrew's name, made unique in the party.
 *
 * @param {{ name: string }} card
 * @param {'pc'|'npc'} kind
 * @param {object[]} members - the party's members now
 */
export function memberFromCard(card, kind, members = []) {
  return {
    id: newMemberId(),
    name: kind === 'npc' ? uniqueMemberName(members, card.name) : card.name,
    kind,
    card: card.name,
  }
}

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
