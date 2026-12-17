// Combat: the initiative list the GM runs and the players see, shared by the
// server (validation, the players' turn order) and the client. See
// docs/combat.md.
import { cardHp, cardPerception } from './card-format.mjs'

/** The most entries a combat holds. */
export const MAX_ENTRIES = 100

/** Combat before it starts: nothing in it. */
export function emptyCombat() {
  return { active: false, turn: 0, entries: [] }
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
    ac: null,
    perception: null,
    notes: '',
    card: '',
    uses: [],
    conditions: [],
    ...fields,
  }
}

/** Spells that are not used up: cantrips, constant and at-will spells, rituals. */
function unlimited(group, rank, spell) {
  return (
    rank.rank === 0 ||
    group.type === 'ritual' ||
    group.type === 'focus' ||
    Boolean(spell.frequency)
  )
}

/** One use per copy: `count` labels, at most 20. */
function copies(label, count, id) {
  const times = Math.min(Math.max(Number(count) || 1, 1), 20)
  return Array.from({ length: times }, () => (id ? { label, id } : { label }))
}

/**
 * The uses a card has to tick off in combat: its items and its spells with
 * a rank, each counted as many times as it has copies. Cantrips, constant and
 * at-will spells, focus spells and rituals are not tracked. A spell or item
 * from the rules library keeps its id, so its use links to the entry.
 *
 * @param {object} card
 * @returns {{ label: string, used: boolean, id?: string }[]}
 */
export function usesFromCard(card) {
  const uses = []
  for (const item of card?.items ?? []) {
    if (item?.name) uses.push(...copies(item.name, item.count, item.id))
  }
  for (const group of card?.spellcasting ?? []) {
    for (const rank of group.ranks ?? []) {
      for (const spell of rank.spells ?? []) {
        if (!spell?.name || unlimited(group, rank, spell)) continue
        const id = spell.id ? `${spell.id}?rank=${rank.rank}` : undefined
        uses.push(...copies(spell.name, spell.count, id))
      }
    }
  }
  return uses.slice(0, 100).map((use) => ({ ...use, used: false }))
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
  return newEntry({
    name: uniqueEntryName(combat, card.name),
    kind: 'npc',
    hp,
    maxHp: hp,
    ac: wholeOrNull(card.ac),
    perception: wholeOrNull(cardPerception(card)),
    card: card.name,
    uses: usesFromCard(card),
  })
}

/** A combat entry for a party member. */
export function entryFromMember(member) {
  return newEntry({
    name: member.name,
    kind: 'pc',
    hp: member.maxHp ?? null,
    maxHp: member.maxHp ?? null,
    ac: wholeOrNull(member.ac),
    perception: wholeOrNull(member.perception),
    card: member.card ?? '',
  })
}

function wholeOrNull(value) {
  return Number.isInteger(value) ? value : null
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

/** Starts the encounter: sorted by initiative, the first entry's turn. */
export function startCombat(combat) {
  const sorted = sortEntries({ ...combat, active: false })
  return { ...sorted, active: true, turn: 0 }
}

/** The next entry's turn; after the last, back to the first. */
export function nextTurn(combat) {
  if (!combat.active || combat.entries.length === 0) return combat
  const turn = combat.turn + 1
  return { ...combat, turn: turn >= combat.entries.length ? 0 : turn }
}

/** Jumps the turn to the entry with `id`. */
export function turnTo(combat, id) {
  if (!combat.active) return combat
  const turn = combat.entries.findIndex((entry) => entry.id === id)
  return turn === -1 || turn === combat.turn ? combat : { ...combat, turn }
}

/** Ends the encounter: NPCs leave, PCs stay with their initiative cleared. */
export function endCombat(combat) {
  return {
    active: false,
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

/**
 * Moves an entry so it lands at `to` (an index in the list as it is now,
 * before the move: dropping on a row puts the entry where that row is). The
 * turn stays on its entry.
 */
export function moveEntryTo(combat, id, to) {
  const index = combat.entries.findIndex((entry) => entry.id === id)
  if (index === -1) return combat
  const target = Math.max(0, Math.min(to, combat.entries.length))
  // Removing the entry first shifts the rows below it up by one.
  const at = target > index ? target - 1 : target
  if (at === index) return combat
  const current = currentEntry(combat)?.id
  const entries = combat.entries.slice()
  const [entry] = entries.splice(index, 1)
  entries.splice(at, 0, entry)
  return withTurnOn(combat, entries, current)
}

/**
 * Adds an entry. Before the encounter it goes to the end; during it, it goes
 * in initiative order, before the first entry with a lower initiative (after
 * any with the same), or at the end when it has none. The turn stays put.
 */
export function insertEntry(combat, entry) {
  if (!combat.active) return { ...combat, entries: [...combat.entries, entry] }
  const current = currentEntry(combat)?.id
  const value = entry.initiative
  let at = combat.entries.length
  if (value !== null && value !== undefined) {
    const lower = combat.entries.findIndex(
      (other) => other.initiative === null || other.initiative < value,
    )
    if (lower !== -1) at = lower
  }
  const entries = combat.entries.slice()
  entries.splice(at, 0, entry)
  return withTurnOn(combat, entries, current)
}

/**
 * Keeps the party's rows in step with the party: each member has a PC row
 * (a new one joins as `insertEntry` places it) and a PC row whose member has
 * left the party leaves. Rows match members by name, case ignored. Returns
 * `combat` itself when nothing changes.
 */
export function syncParty(combat, members) {
  const key = (name) =>
    String(name ?? '')
      .trim()
      .toLowerCase()
  const names = new Set(
    members.map((member) => key(member.name)).filter(Boolean),
  )
  let next = combat
  for (const entry of combat.entries) {
    if (entry.kind === 'pc' && !names.has(key(entry.name)))
      next = removeEntry(next, entry.id)
  }
  for (const member of members) {
    const name = String(member.name ?? '').trim()
    if (!name) continue
    const has = next.entries.some(
      (entry) => entry.kind === 'pc' && key(entry.name) === key(name),
    )
    if (!has) next = insertEntry(next, entryFromMember({ ...member, name }))
  }
  return next
}

/** HP after a change: `by` is added (negative is damage), kept between 0 and max. */
export function adjustHp(entry, by) {
  if (!Number.isInteger(entry.hp) && !Number.isInteger(entry.maxHp))
    return entry
  const hp = (Number.isInteger(entry.hp) ? entry.hp : entry.maxHp) + by
  const top = Number.isInteger(entry.maxHp) ? entry.maxHp : Infinity
  return { ...entry, hp: Math.max(0, Math.min(top, hp)) }
}

/** The most conditions an entry holds. */
export const MAX_CONDITIONS = 30

/** The `rules:` target of a condition: its id, with `?value=` when valued. */
export function conditionHref(condition) {
  return Number.isInteger(condition?.value)
    ? `${condition.id}?value=${condition.value}`
    : condition.id
}

function valueOf(value) {
  const number = Number(value)
  return Number.isInteger(number) && number >= 1 ? Math.min(number, 99) : null
}

/**
 * The fields that give an entry a condition, or set its value when it has
 * it already. `value` is null for a condition without one.
 *
 * @returns {{ conditions: { id: string, value: number|null }[] }}
 */
export function setCondition(entry, id, value = null) {
  const conditions = entry.conditions ?? []
  const next = { id, value: valueOf(value) }
  if (conditions.some((condition) => condition.id === id)) {
    return {
      conditions: conditions.map((condition) =>
        condition.id === id ? next : condition,
      ),
    }
  }
  return { conditions: [...conditions, next].slice(0, MAX_CONDITIONS) }
}

/** The fields that take a condition off an entry. */
export function removeCondition(entry, id) {
  return {
    conditions: (entry.conditions ?? []).filter(
      (condition) => condition.id !== id,
    ),
  }
}

/**
 * The fields that lower a valued condition by one, taking it off at 0 (the
 * end of a turn for Frightened). A condition without a value comes off.
 */
export function lowerCondition(entry, id) {
  const found = (entry.conditions ?? []).find(
    (condition) => condition.id === id,
  )
  if (!found) return { conditions: entry.conditions ?? [] }
  if (!Number.isInteger(found.value) || found.value <= 1)
    return removeCondition(entry, id)
  return setCondition(entry, id, found.value - 1)
}

/**
 * What the players see: PC names, each run of NPCs as one "NPCs" line, and
 * which line's turn it is. No HP, notes or uses.
 *
 * @returns {{ active: boolean, rows: { name: string, current: boolean, npc: boolean }[] }}
 */
export function turnOrder(combat) {
  if (!combat?.active) return { active: false, rows: [] }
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
  return { active: true, rows }
}
