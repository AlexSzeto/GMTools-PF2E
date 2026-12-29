// Combat: the initiative list the GM runs and the players see, shared by the
// server (validation, the players' turn order) and the client. See
// docs/combat.md.
import { cardHp } from './card-format.mjs'
import { baseName, isAdjustment } from './monster-adjustment.mjs'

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
    notes: '',
    card: '',
    rules: '',
    adjustment: '',
    member: '',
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

/** The most of one item or spell a stack counts. */
export const MAX_USE_COUNT = 99

/** A whole number between 0 and `MAX_USE_COUNT`. */
function useCount(value, fallback = 1) {
  const n = Number.isFinite(Number(value))
    ? Math.trunc(Number(value))
    : fallback
  return Math.min(Math.max(n, 0), MAX_USE_COUNT)
}

/** Adds `use` to `uses`, or its count to the same stack already there. */
function addStack(uses, use) {
  const same = uses.find(
    (other) =>
      other.kind === use.kind &&
      other.label === use.label &&
      (other.id ?? '') === (use.id ?? '') &&
      (other.rank ?? null) === (use.rank ?? null),
  )
  if (same) same.count = useCount(same.count + use.count)
  else uses.push(use)
}

/**
 * The uses a card has to count down in combat: a stack for each item and
 * each spell with a rank, counting its copies. Cantrips, constant and
 * at-will spells, focus spells and rituals are not tracked. A spell or item
 * from the rules library keeps its id, so its use links to the entry; a
 * spell's id carries the rank it is cast at.
 *
 * @param {object} card
 * @returns {{ label: string, count: number, kind: 'item'|'spell', id?: string, rank?: number }[]}
 */
export function usesFromCard(card) {
  const uses = []
  for (const item of card?.items ?? []) {
    if (!item?.name) continue
    addStack(uses, {
      label: item.name,
      ...(item.id ? { id: item.id } : {}),
      count: useCount(item.count ?? 1, 1),
      kind: 'item',
    })
  }
  for (const group of card?.spellcasting ?? []) {
    for (const rank of group.ranks ?? []) {
      for (const spell of rank.spells ?? []) {
        if (!spell?.name || unlimited(group, rank, spell)) continue
        addStack(uses, {
          label: spell.name,
          ...(spell.id ? { id: `${spell.id}?rank=${rank.rank}` } : {}),
          count: useCount(spell.count ?? 1, 1),
          kind: 'spell',
          rank: rank.rank,
        })
      }
    }
  }
  return uses.slice(0, 100)
}

/**
 * Uses saved by an earlier build, one `{ label, used, id? }` per copy, as
 * stacks: the copies not used are its count. A `spell/…?rank=N` use is a
 * spell at rank N; anything else is an item. Uses that already have a count
 * are kept as they are, so a second run changes nothing.
 *
 * @param {object[]} uses
 * @returns {object[]}
 */
export function stackUses(uses) {
  if (!Array.isArray(uses)) return uses
  if (uses.every((use) => Number.isFinite(use?.count))) return uses
  const stacks = []
  for (const use of uses) {
    if (!use || typeof use !== 'object' || !use.label) continue
    if (Number.isFinite(use.count)) {
      addStack(stacks, { ...use })
      continue
    }
    const id = typeof use.id === 'string' && use.id ? use.id : null
    const rank = id?.startsWith('spell/')
      ? Number(/[?&]rank=(\d+)/.exec(id)?.[1] ?? NaN)
      : NaN
    addStack(stacks, {
      label: use.label,
      ...(id ? { id } : {}),
      count: use.used ? 0 : 1,
      kind: id?.startsWith('spell/') ? 'spell' : 'item',
      ...(Number.isInteger(rank) ? { rank } : {}),
    })
  }
  return stacks
}

/** An entry's uses with the stack at `index` set to `count` (0 to 99). */
export function setUseCount(entry, index, count) {
  return (entry.uses ?? []).map((use, i) =>
    i === index ? { ...use, count: useCount(count, use.count) } : use,
  )
}

/** An entry's uses with `delta` added to the stack at `index`. */
export function changeUseCount(entry, index, delta) {
  const use = entry.uses?.[index]
  return use ? setUseCount(entry, index, use.count + delta) : entry.uses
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

/**
 * A combat entry for a reference card, under the card's own name: copies of
 * a card share it and are told apart by their token (`addCopies`). An Elite or Weak card (from
 * `adjustCard`) joins under its adjusted name and HP, and the entry keeps the
 * card's own name and the adjustment, so Show the homebrew opens it the same
 * way. A library creature (made a card with `cardFromEntry`) passes its
 * library id as `rules`, and the entry keeps that instead of a card name.
 *
 * @param {object} combat
 * @param {object} card
 * @param {{ rules?: string }} [from]
 */
export function entryFromCard(combat, card, { rules = '' } = {}) {
  const hp = cardHp(card)
  const adjustment = isAdjustment(card.adjustment) ? card.adjustment : ''
  return newEntry({
    name: String(card.name ?? '').trim(),
    kind: 'npc',
    hp,
    maxHp: hp,
    card: rules ? '' : adjustment ? baseName(card.name, adjustment) : card.name,
    rules,
    adjustment,
    uses: usesFromCard(card),
  })
}

/** A combat entry for a party member: a PC, or one of the party's NPCs. */
export function entryFromMember(member) {
  return newEntry({
    name: member.name,
    kind: member.kind === 'npc' ? 'npc' : 'pc',
    hp: member.maxHp ?? null,
    maxHp: member.maxHp ?? null,
    card: member.card ?? '',
    member: member.id ?? '',
  })
}

/** Whether an entry is a party member's row (a PC row is, even an old one). */
export function isPartyEntry(entry) {
  return Boolean(entry.member) || entry.kind === 'pc'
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

/**
 * Ends the encounter: creatures leave, the party (PCs and the party's NPCs)
 * stays with its initiative cleared.
 */
export function endCombat(combat) {
  return {
    active: false,
    turn: 0,
    entries: combat.entries
      .filter(isPartyEntry)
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
 * What makes rows copies of one creature: the same homebrew or library
 * creature with the same Elite/Weak adjustment, or, for a typed creature,
 * the same name (case ignored). Null for a party row, which is never a copy.
 */
export function creatureKey(entry) {
  if (!entry || isPartyEntry(entry)) return null
  const adjustment = entry.adjustment ?? ''
  if (entry.card) return `card:${entry.card.trim().toLowerCase()}:${adjustment}`
  if (entry.rules) return `rules:${entry.rules}:${adjustment}`
  return `name:${String(entry.name ?? '')
    .trim()
    .toLowerCase()}`
}

const TOKEN = /^Token (\d+)\b/

/** The token number at the start of an entry's notes, or null. */
export function tokenNumber(entry) {
  const match = TOKEN.exec(entry?.notes ?? '')
  return match ? Number(match[1]) : null
}

/**
 * Adds `count` copies of one creature, each `newEntry(fields)` placed by
 * `insertEntry`, all under the same name. When the creature then has more
 * than one row, every row of it carries `Token n` in its notes: numbers
 * continue from the highest already there, and an earlier row with blank
 * notes and no token is numbered first, in list order. One copy alone gets
 * no token.
 *
 * @param {object} combat
 * @param {object} fields - The entry's fields, without an id
 * @param {number} count
 */
export function addCopies(combat, fields, count) {
  // Each copy gets its own id.
  const { id: _id, ...shared } = fields
  fields = shared
  const key = creatureKey(newEntry(fields))
  const same = key
    ? combat.entries.filter((entry) => creatureKey(entry) === key)
    : []
  const tokens = count + same.length > 1
  let next = combat
  let highest = Math.max(0, ...same.map((entry) => tokenNumber(entry) ?? 0))
  if (tokens) {
    for (const entry of same) {
      if (tokenNumber(entry) !== null || entry.notes) continue
      highest += 1
      next = updateEntry(next, entry.id, { notes: `Token ${highest}` })
    }
  }
  for (let copy = 0; copy < count; copy += 1) {
    const notes = tokens ? `Token ${(highest += 1)}` : (fields.notes ?? '')
    next = insertEntry(next, newEntry({ ...fields, notes }))
  }
  return next
}

/**
 * Sets an entry's initiative, and the same on every other row of its
 * creature (`creatureKey`): copies act together, as in the old DM tools.
 * Returns `combat` itself when nothing changes.
 */
export function shareInitiative(combat, id, initiative) {
  const entry = combat.entries.find((e) => e.id === id)
  if (!entry) return combat
  const key = creatureKey(entry)
  const changes = combat.entries.filter(
    (e) =>
      (e.id === id || (key !== null && creatureKey(e) === key)) &&
      e.initiative !== initiative,
  )
  if (changes.length === 0) return combat
  const ids = new Set(changes.map((e) => e.id))
  return {
    ...combat,
    entries: combat.entries.map((e) =>
      ids.has(e.id) ? { ...e, initiative } : e,
    ),
  }
}

/**
 * Keeps the party's rows in step with the party: each member (PC or NPC)
 * has a row, matched by its id in `member`; an old PC row with no `member`
 * is claimed by name, case ignored. A matched row takes the member's name,
 * kind and card and keeps everything else (HP, initiative, conditions,
 * uses). A new member joins as `insertEntry` places it (at the end when it
 * has no initiative, mid-encounter too), and a party row whose member left
 * leaves. Returns `combat` itself when nothing changes.
 */
export function syncParty(combat, members) {
  const key = (name) =>
    String(name ?? '')
      .trim()
      .toLowerCase()
  const live = members.filter((member) => String(member.name ?? '').trim())
  const claimed = new Map()
  for (const member of live) {
    const row =
      combat.entries.find((entry) => member.id && entry.member === member.id) ??
      combat.entries.find(
        (entry) =>
          entry.kind === 'pc' &&
          !entry.member &&
          ![...claimed.values()].includes(entry.id) &&
          key(entry.name) === key(member.name),
      )
    if (row) claimed.set(member, row.id)
  }
  const kept = new Set(claimed.values())
  let next = combat
  for (const entry of combat.entries) {
    if (isPartyEntry(entry) && !kept.has(entry.id))
      next = removeEntry(next, entry.id)
  }
  for (const member of live) {
    const name = String(member.name).trim()
    const id = claimed.get(member)
    if (id) {
      const entry = next.entries.find((e) => e.id === id)
      const patch = {
        name,
        kind: member.kind === 'npc' ? 'npc' : 'pc',
        card: member.card ?? '',
        member: member.id ?? '',
      }
      // A row saved before `member` existed has none: that is ''.
      const same = Object.entries(patch).every(
        ([k, v]) => (entry[k] ?? '') === v,
      )
      if (!same) next = updateEntry(next, id, patch)
    } else {
      next = insertEntry(next, entryFromMember({ ...member, name }))
    }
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

/** The highest number a condition counts to. */
export const MAX_CONDITION_VALUE = 99

/** The longest free text condition. */
export const MAX_CONDITION_TEXT = 80

/**
 * Which condition this is on its entry: a library condition by its id, a
 * free text one by its text, case aside.
 */
export function conditionKey(condition) {
  if (condition?.id) return condition.id
  return `text:${String(condition?.text ?? '')
    .trim()
    .toLowerCase()}`
}

/** The `rules:` target of a library condition: its id, with `?value=` when it has a number. */
export function conditionHref(condition) {
  if (!condition?.id) return ''
  return Number.isInteger(condition.value)
    ? `${condition.id}?value=${condition.value}`
    : condition.id
}

/** A condition's number, 0 to 99, or null for none. */
function valueOf(value) {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  return Number.isInteger(number) && number >= 0
    ? Math.min(number, MAX_CONDITION_VALUE)
    : null
}

/**
 * A condition to put on an entry: `{ id, value }` for one from the rules
 * library, `{ text, value }` for one typed in. Null when it is neither.
 */
export function newCondition({ id, text, value = null }) {
  if (id) return { id, value: valueOf(value) }
  const typed = String(text ?? '')
    .trim()
    .slice(0, MAX_CONDITION_TEXT)
  return typed ? { text: typed, value: valueOf(value) } : null
}

/**
 * The fields that give an entry a condition, or set its number when it has
 * it already. Takes a condition (`{ id }` or `{ text }`, with `value`), or a
 * library id and a value.
 *
 * @returns {{ conditions: object[] }}
 */
export function setCondition(entry, condition, value = null) {
  const conditions = entry.conditions ?? []
  const next = newCondition(
    typeof condition === 'string' ? { id: condition, value } : condition,
  )
  if (!next) return { conditions }
  const key = conditionKey(next)
  if (conditions.some((c) => conditionKey(c) === key)) {
    return {
      conditions: conditions.map((c) =>
        conditionKey(c) === key ? { ...c, value: next.value } : c,
      ),
    }
  }
  return { conditions: [...conditions, next].slice(0, MAX_CONDITIONS) }
}

/** The fields that set the number of an entry's condition, found by key. */
export function setConditionValue(entry, key, value) {
  const conditions = entry.conditions ?? []
  return {
    conditions: conditions.map((c) =>
      conditionKey(c) === key ? { ...c, value: valueOf(value) } : c,
    ),
  }
}

/** The fields that take a condition off an entry, found by key. */
export function removeCondition(entry, key) {
  return {
    conditions: (entry.conditions ?? []).filter(
      (condition) => conditionKey(condition) !== key,
    ),
  }
}

/**
 * The fields that raise a condition by one. One without a number gets 1.
 */
export function raiseCondition(entry, key) {
  const found = (entry.conditions ?? []).find((c) => conditionKey(c) === key)
  if (!found) return { conditions: entry.conditions ?? [] }
  const value = Number.isInteger(found.value) ? found.value + 1 : 1
  return setConditionValue(entry, key, value)
}

/**
 * The fields that lower a condition by one, down to 0. It stays on: taking
 * it off is Remove. One at 0 or without a number does not change.
 */
export function lowerCondition(entry, key) {
  const found = (entry.conditions ?? []).find((c) => conditionKey(c) === key)
  if (!found || !Number.isInteger(found.value) || found.value <= 0)
    return { conditions: entry.conditions ?? [] }
  return setConditionValue(entry, key, found.value - 1)
}

/**
 * What the players see: the party's names (PCs and the party's NPCs), each
 * run of other creatures as one "NPCs" line, and which line's turn it is. No HP, notes or uses.
 *
 * @returns {{ active: boolean, rows: { name: string, current: boolean, npc: boolean }[] }}
 */
export function turnOrder(combat) {
  if (!combat?.active) return { active: false, rows: [] }
  const rows = []
  combat.entries.forEach((entry, index) => {
    const current = index === combat.turn
    const last = rows[rows.length - 1]
    // A creature's name stays hidden; the party's NPCs are named, as PCs are.
    const hidden = entry.kind === 'npc' && !entry.member
    if (hidden && last?.npc) {
      last.current = last.current || current
      return
    }
    rows.push({
      name: hidden ? 'NPCs' : entry.name,
      current,
      npc: hidden,
    })
  })
  return { active: true, rows }
}
