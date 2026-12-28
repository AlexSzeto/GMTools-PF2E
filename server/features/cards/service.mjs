/**
 * Reference card library: the campaign's stat cards, one file per card in
 * `cards/<slug>.json`, each a creature entry in the rules entry format
 * (docs/rules.md). A card is named by its `name`; names match
 * case-insensitively, and the file is named after the name's slug. Writes are
 * atomic and queued per file.
 */
import fs from 'fs'
import path from 'path'
import { sameCardName } from '../../../public/js/shared/card-format.mjs'
import { createFileQueue, writeFileAtomic } from '../../core/safe-write.mjs'
import { CampaignPathError } from '../campaign/errors.mjs'
import { resolveInside } from '../campaign/service.mjs'
import { cardId, sanitizeCard } from './sanitizer.mjs'

/** A name from a request: a non-empty string, trimmed. */
function requireName(name) {
  if (typeof name !== 'string' || !name.trim()) {
    throw new CampaignPathError('A card name is required', 400)
  }
  return name.trim()
}

/** Picture files a card illustration may be. */
export const ILLUSTRATION_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.svg',
  '.avif',
])

/** The campaign folder card art lives in, as the old app laid it out. */
export const ILLUSTRATION_FOLDER = 'card-illustrations'

/** The campaign folder the cards live in. */
export const CARD_FOLDER = 'cards'

/**
 * @param {{ campaign: { getFolder: () => string }, log?: Function,
 *   onRenamed?: (oldName: string, newName: string) => void,
 *   onRemoved?: (name: string) => void }} deps
 */
export function createCardLibraryService({
  campaign,
  log = () => {},
  onRenamed = () => {},
  onRemoved = () => {},
}) {
  // What else follows a card (the party) hears about renames and deletes; a
  // failure there is logged and never fails the card's own save.
  const tell = (hook, ...args) => {
    try {
      hook(...args)
    } catch (error) {
      log('warn', `After a homebrew change: ${error.message}`)
    }
  }

  const queue = createFileQueue()

  const folder = () => path.join(campaign.getFolder(), CARD_FOLDER)
  const fileFor = (id) =>
    path.join(folder(), `${id.slice('card/'.length)}.json`)

  /** Every readable card file, as `{ card, file }`. A bad file is skipped. */
  function readAll() {
    const dir = folder()
    if (!fs.existsSync(dir)) return []
    const found = []
    for (const name of fs.readdirSync(dir).sort()) {
      if (!name.endsWith('.json') || name.startsWith('.')) continue
      const file = path.join(dir, name)
      try {
        const card = JSON.parse(fs.readFileSync(file, 'utf8'))
        if (card && typeof card.name === 'string' && card.name.trim()) {
          found.push({ card, file })
        }
      } catch (error) {
        log('warn', `Skipped the card file ${name}: ${error.message}`)
      }
    }
    return found
  }

  function find(name) {
    return readAll().find(({ card }) => sameCardName(card.name, name))
  }

  /** Every card, sorted by name. */
  function list() {
    return readAll()
      .map(({ card }) => card)
      .sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
      )
  }

  /** One card by name. @throws {CampaignPathError} 404 when there is none */
  function get(name) {
    const wanted = requireName(name)
    const found = find(wanted)
    if (!found)
      throw new CampaignPathError(`No homebrew named "${wanted}"`, 404)
    return found.card
  }

  /**
   * Add a card or replace one. `originalName` is the card being changed
   * (its old name when renaming); without it the card is new, or replaces
   * the card that has its name. The body is the whole card.
   *
   * @param {*} body
   * @param {{ originalName?: string }} [options]
   * @returns {Promise<object>} the card as saved
   */
  async function save(body, { originalName } = {}) {
    const card = sanitizeCard(body)
    const replacing =
      typeof originalName === 'string' && originalName.trim()
        ? originalName.trim()
        : card.name
    const all = readAll()
    const current = all.find((item) => sameCardName(item.card.name, replacing))
    if (!current && replacing !== card.name) {
      throw new CampaignPathError(`No homebrew named "${replacing}"`, 404)
    }
    const target = fileFor(card.id)
    const taken = all.find(
      (item) =>
        item !== current &&
        (sameCardName(item.card.name, card.name) ||
          path.resolve(item.file) === path.resolve(target)),
    )
    if (taken) {
      throw new CampaignPathError(
        sameCardName(taken.card.name, card.name)
          ? `There is already a homebrew named "${taken.card.name}"`
          : `"${card.name}" would share a file with the homebrew "${taken.card.name}"`,
        409,
      )
    }
    fs.mkdirSync(folder(), { recursive: true })
    await queue.run(target, () =>
      writeFileAtomic(target, `${JSON.stringify(card, null, 2)}\n`),
    )
    if (current && path.resolve(current.file) !== path.resolve(target)) {
      await queue.run(current.file, () =>
        fs.rmSync(current.file, { force: true }),
      )
    }
    // A change of case is a rename too: the party shows the card's name.
    if (current && current.card.name !== card.name) {
      tell(onRenamed, current.card.name, card.name)
    }
    return card
  }

  /** Delete a card. @throws {CampaignPathError} 404 when there is none */
  async function remove(name) {
    const wanted = requireName(name)
    const found = find(wanted)
    if (!found)
      throw new CampaignPathError(`No homebrew named "${wanted}"`, 404)
    await queue.run(found.file, () => fs.rmSync(found.file, { force: true }))
    tell(onRemoved, found.card.name)
  }

  function illustrationFolder() {
    return path.join(campaign.getFolder(), ILLUSTRATION_FOLDER)
  }

  /** Every picture under `card-illustrations/`, as paths relative to it. */
  function listIllustrations() {
    const base = illustrationFolder()
    const found = []
    const walk = (dir) => {
      if (!fs.existsSync(dir)) return
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith('.')) continue
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) walk(full)
        else if (
          ILLUSTRATION_EXTENSIONS.has(path.extname(entry.name).toLowerCase())
        ) {
          found.push(path.relative(base, full).split(path.sep).join('/'))
        }
      }
    }
    walk(base)
    return found.sort((a, b) => a.localeCompare(b))
  }

  /** The absolute path of a picture under `card-illustrations/`; 404 when missing. */
  function illustrationFile(relativePath) {
    const file = resolveInside(illustrationFolder(), relativePath)
    if (
      !ILLUSTRATION_EXTENSIONS.has(path.extname(file).toLowerCase()) ||
      !fs.existsSync(file) ||
      !fs.statSync(file).isFile()
    ) {
      throw new CampaignPathError('No such card illustration', 404)
    }
    return file
  }

  return { list, get, save, remove, listIllustrations, illustrationFile }
}
