// Combat: the initiative list the GM runs and the players see, shared by the
// server (validation, the players' turn order) and the client. See
// docs/combat.md.
import { cardHp, cardPerception, cardStat } from './card-format.mjs'

/** The most entries a combat holds. */
export const MAX_ENTRIES = 100

/** Combat before it starts: nothing in it. */
export function emptyCombat() {
  return { active: false, round: 0, turn: 0, entries: [] }
}

let idCounter = 0

/** A fresh entry id. */
export function newEntryId() {
  idCounter += 1
  const random =
    globalThis.crypto?.randomUUID?.().slice(0, 8) ??
    Math.random().toString(36).slice(2, 10)
  return `e${Date.now().toString(36)}${idCounter}${random}`
}

/** A combat entry with every field filled. */
export function newEntry(fields = {}) {
  return {
    id: newEntryId(),
    name: '',
    kind: 'npc',
    initiative: null,
    hp: null,
    maxHp: null,
    notes: '',
    card: '',
    uses: [],
    ...fields,
  }
}

/** `potion (2)` or `heal (x2)` → two labels; anything else → one. */
function expandCount(text) {
  const label = text.trim()
  if (!label) return []
  const match = label.match(/^(.*?)\s*\(x?(\d+)\)$/i)
  if (match && match[1].trim()) {
    const count = Math.min(Number(match[2]), 20)
    return Array(count).fill(match[1].trim())
  }
  return [label]
}

/** Spell groups that are not used up: cantrips, constant, at will, rituals. */
const UNLIMITED = /cantrip|constant|at will|ritual/i

/**
 * The uses a card has to tick off in combat: its Items, and its Spells by
 * rank group (`**2nd** heal (2), bless`), each `(2)` counted twice.
 * Cantrips, constant, at-will spells and rituals are not tracked.
 *
 * @param {object} card
 * @returns {{ label: string, used: boolean }[]}
 */
export function usesFromCard(card) {
  const labels = []
  for (const item of String(cardStat(card, 'Items') ?? '').split(',')) {
    labels.push(...expandCount(item))
  }
  const spells = String(cardStat(card, 'Spells') ?? '')
  const groups = /\*\*([^*]+)\*\*([^;]*)/g
  let match
  while ((match = groups.exec(spells)) !== null) {
    if (UNLIMITED.test(match[1])) continue
    for (const spell of match[2].split(',')) {
      if (UNLIMITED.test(spell)) continue
      labels.push(...expandCount(spell.replace(/[*_]/g, '')))
    }
  }
  return labels.slice(0, 100).map((label) => ({ label, used: false }))
}

/** `name`, or `name 2`, `name 3` … when the combat already has it. */
export function uniqueEntryName(combat, name) {
  const taken = new Set(
    (combat?.entries ?? []).map((entry) => entry.name.trim().toLowerCase()),
  )
  const base = String(name ?? '').trim()
  if (!taken.has(base.toLowerCase())) return base
  let n = 2
  while (taken.has(`${base} ${n}`.toLowerCase())) n += 1
  return `${base} ${n}`
}

/** A combat entry for a reference card. */
export function entryFromCard(combat, card) {
  const hp = cardHp(card)
  const perception = cardPerception(card)
  return newEntry({
    name: uniqueEntryName(combat, card.name),
    kind: 'npc',
    hp,
    maxHp: hp,
    notes:
      perception === null
        ? ''
        : `Per ${perception < 0 ? perception : `+${perception}`}`,
    card: card.name,
    uses: usesFromCard(card),
  })
}

/** A combat entry for a party member. */
export function entryFromMember(member) {
  const per = member.perception
  return newEntry({
    name: member.name,
    kind: 'pc',
    hp: member.maxHp ?? null,
    maxHp: member.maxHp ?? null,
    notes: Number.isInteger(per) ? `Per ${per < 0 ? per : `+${per}`}` : '',
    card: member.card ?? '',
  })
}

/** The entry whose turn it is, or null. */
export function currentEntry(combat) {
  return combat.active ? (combat.entries[combat.turn] ?? null) : null
}

/** Keeps `turn` on the entry with `id` (or in range when it is gone). */
function withTurnOn(combat, entries, id) {
  const index = entries.findIndex((entry) => entry.id === id)
  const turn =
    index !== -1
      ? index
      : Math.min(combat.turn, Math.max(entries.length - 1, 0))
  return { ...combat, entries, turn }
}

/**
 * Highest initiative first; blanks last; on a tie, NPCs before PCs (enemies
 * win ties), then the list's order. The current turn stays on its entry.
 */
export function sortEntries(combat) {
  const current = currentEntry(combat)?.id
  const entries = combat.entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => {
      const ai = a.entry.initiative
      const bi = b.entry.initiative
      if (ai === null && bi !== null) return 1
      if (bi === null && ai !== null) return -1
      if (ai !== bi) return bi - ai
      if (a.entry.kind !== b.entry.kind) return a.entry.kind === 'npc' ? -1 : 1
      return a.index - b.index
    })
    .map(({ entry }) => entry)
  return withTurnOn(combat, entries, current)
}

/** Sorts and starts round 1 on the first entry. */
export function startCombat(combat) {
  const sorted = sortEntries({ ...combat, active: false })
  return { ...sorted, active: true, round: 1, turn: 0 }
}

/** The next entry's turn; after the last, round + 1 and back to the first. */
export function nextTurn(combat) {
  if (!combat.active || combat.entries.length === 0) return combat
  const turn = combat.turn + 1
  return turn >= combat.entries.length
    ? { ...combat, turn: 0, round: combat.round + 1 }
    : { ...combat, turn }
}

/** The previous entry's turn; before the first, the last of the round before. */
export function previousTurn(combat) {
  if (!combat.active || combat.entries.length === 0) return combat
  if (combat.turn > 0) return { ...combat, turn: combat.turn - 1 }
  if (combat.round <= 1) return combat
  return { ...combat, turn: combat.entries.length - 1, round: combat.round - 1 }
}

/** Ends combat: NPCs leave, PCs stay with their initiative cleared. */
export function endCombat(combat) {
  return {
    active: false,
    round: 0,
    turn: 0,
    entries: combat.entries
      .filter((entry) => entry.kind === 'pc')
      .map((entry) => ({ ...entry, initiative: null })),
  }
}

/** Removes an entry; the turn stays on the entry it was on. */
export function removeEntry(combat, id) {
  const current = currentEntry(combat)
  const index = combat.entries.findIndex((entry) => entry.id === id)
  const entries = combat.entries.filter((entry) => entry.id !== id)
  if (current?.id === id) {
    // The removed entry's turn passes to the one after it.
    const turn = index >= entries.length ? 0 : index
    return { ...combat, entries, turn }
  }
  return withTurnOn(combat, entries, current?.id)
}

/** Replaces one entry's fields. */
export function updateEntry(combat, id, patch) {
  return {
    ...combat,
    entries: combat.entries.map((entry) =>
      entry.id === id ? { ...entry, ...patch } : entry,
    ),
  }
}

/** Moves an entry up (-1) or down (+1); the turn stays on its entry. */
export function moveEntry(combat, id, by) {
  const index = combat.entries.findIndex((entry) => entry.id === id)
  const to = index + by
  if (index === -1 || to < 0 || to >= combat.entries.length) return combat
  const current = currentEntry(combat)?.id
  const entries = combat.entries.slice()
  const [entry] = entries.splice(index, 1)
  entries.splice(to, 0, entry)
  return withTurnOn(combat, entries, current)
}

/** HP after damage (positive) or healing (negative), kept between 0 and max. */
export function changeHp(entry, damage) {
  if (!Number.isInteger(entry.hp) && !Number.isInteger(entry.maxHp))
    return entry
  const hp = (Number.isInteger(entry.hp) ? entry.hp : entry.maxHp) - damage
  const top = Number.isInteger(entry.maxHp) ? entry.maxHp : Infinity
  return { ...entry, hp: Math.max(0, Math.min(top, hp)) }
}

/**
 * What the players see: PC names, each run of NPCs as one "NPCs" line, and
 * which line's turn it is. No HP, notes or uses.
 *
 * @returns {{ active: boolean, round: number, rows: { name: string, current: boolean, npc: boolean }[] }}
 */
export function turnOrder(combat) {
  if (!combat?.active) return { active: false, round: 0, rows: [] }
  const rows = []
  combat.entries.forEach((entry, index) => {
    const current = index === combat.turn
    const last = rows[rows.length - 1]
    if (entry.kind === 'npc' && last?.npc) {
      last.current = last.current || current
      return
    }
    rows.push({
      name: entry.kind === 'npc' ? 'NPCs' : entry.name,
      current,
      npc: entry.kind === 'npc',
    })
  })
  return { active: true, round: combat.round, rows }
}

/** The Perception an entry's notes start with (`Per +7`), or null. */
export function perceptionFromNotes(notes) {
  const match = String(notes ?? '').match(/\bper(?:ception)?\s*([+-]?\d+)/i)
  return match ? Number(match[1]) : null
}

/**
 * Rolls initiative (d20 + Perception) for NPC entries that have none.
 *
 * @param {object} combat
 * @param {(entry: object) => number|null} perceptionOf - null means 0
 * @param {() => number} [d20]
 */
export function rollForNpcs(
  combat,
  perceptionOf,
  d20 = () => 1 + Math.floor(Math.random() * 20),
) {
  return {
    ...combat,
    entries: combat.entries.map((entry) =>
      entry.kind === 'npc' && entry.initiative === null
        ? { ...entry, initiative: d20() + (perceptionOf(entry) ?? 0) }
        : entry,
    ),
  }
}

/** Adds party members not already in the fight (by name, case ignored). */
export function addMembers(combat, members) {
  const entries = [...combat.entries]
  for (const member of members) {
    const name = String(member.name ?? '').trim()
    if (!name) continue
    const taken = entries.some(
      (entry) => entry.name.toLowerCase() === name.toLowerCase(),
    )
    if (!taken) entries.push(entryFromMember({ ...member, name }))
  }
  return { ...combat, entries }
}
