// Reference cards on the client: loading, saving and deleting them, where a
// card's art is served from, and the store open card views watch.
import { creatureType } from '../../shared/rules-format.mjs'
import { campaignImageSrc } from '../documents/document-renderers.mjs'
import { createStore } from '../workspace/store.mjs'
import {
  adjustmentLabel,
  isAdjustment,
} from '../../shared/monster-adjustment.mjs'

async function errorFrom(res, fallback) {
  try {
    const body = await res.json()
    if (body?.error) return new Error(body.error)
  } catch {
    // Not JSON: use the fallback.
  }
  return new Error(`${fallback} (${res.status})`)
}

/** Bumped after every card save or delete, so open card views reload. */
export const cardChanges = createStore(0)

/** Tells open card views that the card library changed. */
export function announceCardChange() {
  cardChanges.value = cardChanges.value + 1
}

/**
 * The workspace target of a card, with an Elite or Weak adjustment carried in
 * its path (`Gannandorf?adjustment=elite`), as rules links carry `?rank=`.
 */
export function cardTarget(name, adjustment = '') {
  return {
    kind: 'card',
    path: isAdjustment(adjustment) ? `${name}?adjustment=${adjustment}` : name,
  }
}

/**
 * A card target's path read back: the card's name and its adjustment (''
 * when there is none, or it is not one we know).
 *
 * @param {string} path
 * @returns {{ name: string, adjustment: string }}
 */
export function parseCardPath(path) {
  const text = String(path ?? '')
  const at = text.lastIndexOf('?adjustment=')
  if (at === -1) return { name: text, adjustment: '' }
  const adjustment = text.slice(at + '?adjustment='.length)
  return {
    name: text.slice(0, at),
    adjustment: isAdjustment(adjustment) ? adjustment : '',
  }
}

/** A card panel's title: "Elite Gannandorf", or just the name. */
export function cardTitle(name, adjustment = '') {
  const label = adjustmentLabel(adjustment)
  return label ? `${label} ${name}` : name
}

/** Every card in the campaign, sorted by name. */
export async function fetchCards() {
  const res = await fetch('/api/campaign/cards')
  if (!res.ok) throw await errorFrom(res, 'Could not list the homebrews')
  return res.json()
}

/** One card by name. */
export async function fetchCard(name) {
  const res = await fetch(
    `/api/campaign/cards/one?name=${encodeURIComponent(name)}`,
  )
  if (!res.ok) throw await errorFrom(res, `Could not load the homebrew ${name}`)
  return res.json()
}

/**
 * Save a card: a new one, or the card named `originalName` (its old name
 * when renaming). Tells open views on success.
 *
 * @param {object} card
 * @param {string} [originalName]
 * @returns {Promise<object>} The card as saved
 */
export async function saveCard(card, originalName) {
  const query = originalName ? `?name=${encodeURIComponent(originalName)}` : ''
  const res = await fetch(`/api/campaign/cards${query}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(card),
  })
  if (!res.ok) throw await errorFrom(res, 'Could not save the homebrew')
  const saved = await res.json()
  announceCardChange()
  return saved
}

/** Delete a card. Tells open views on success. */
export async function deleteCard(name) {
  const res = await fetch(
    `/api/campaign/cards?name=${encodeURIComponent(name)}`,
    { method: 'DELETE' },
  )
  if (!res.ok) throw await errorFrom(res, 'Could not delete the homebrew')
  announceCardChange()
}

/** Pictures in the campaign's `card-illustrations/` folder. */
export async function fetchCardIllustrations() {
  const res = await fetch('/api/campaign/cards/illustrations')
  if (!res.ok) throw await errorFrom(res, 'Could not list card illustrations')
  return res.json()
}

/** Prefix of an illustration in the campaign's `card-illustrations/` folder. */
export const CARD_ART_PREFIX = 'card-illustrations/'

/**
 * Where a card's illustration is served from. A web address is used as it
 * is, `card-illustrations/…` comes from that campaign folder, and anything
 * else is a picture of the image library.
 *
 * @param {string} [path]
 * @returns {string|null}
 */
export function cardImageSrc(path) {
  if (typeof path !== 'string' || !path.trim()) return null
  const value = path.trim()
  if (/^https?:\/\//i.test(value)) return value
  if (value.startsWith(CARD_ART_PREFIX)) {
    return `/campaign-card-art/${value
      .slice(CARD_ART_PREFIX.length)
      .split('/')
      .map(encodeURIComponent)
      .join('/')}`
  }
  return campaignImageSrc(value)
}

/**
 * Cards whose name, type (`Creature 3`, `Cleric 2`) or traits hold every
 * word of `text`.
 * @param {object[]} cards
 * @param {string} text
 */
export function filterCards(cards, text) {
  const words = String(text ?? '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
  if (!words.length) return cards
  return cards.filter((card) => {
    const haystack = [card.name, creatureType(card), ...(card.traits ?? [])]
      .join(' ')
      .toLowerCase()
    return words.every((word) => haystack.includes(word))
  })
}
