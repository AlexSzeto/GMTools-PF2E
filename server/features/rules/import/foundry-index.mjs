/**
 * Reads a Foundry pf2e checkout: the pack list from `system.pf2e.json`, each
 * pack's documents by id and by name (loaded when first asked for), journal
 * pages, and the `@Localize` dictionary from `static/lang`.
 */
import fs from 'fs'
import path from 'path'

/** Language files merged for `@Localize` and trait descriptions, in order. */
const LANGUAGE_FILES = ['en.json', 're-en.json', 'action-en.json']

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

function merge(into, from) {
  for (const [key, value] of Object.entries(from)) {
    if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      into[key] &&
      typeof into[key] === 'object'
    ) {
      merge(into[key], value)
    } else {
      into[key] = value
    }
  }
  return into
}

/** Every `.json` document under a folder, skipping Foundry's folder lists. */
function documentFiles(dir) {
  const files = []
  const walk = (folder) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name.endsWith('.json') && entry.name !== '_folders.json') {
        files.push(full)
      }
    }
  }
  if (fs.existsSync(dir)) walk(dir)
  return files.sort()
}

/**
 * @param {string} root - The checkout (holds `system.pf2e.json`)
 */
export function createFoundryIndex(root) {
  const systemFile = path.join(root, 'system.pf2e.json')
  if (!fs.existsSync(systemFile)) {
    throw new Error(
      `No Foundry pf2e checkout at ${root} (system.pf2e.json is missing)`,
    )
  }
  const system = readJson(systemFile)
  /** pack name → absolute folder */
  // `system.pf2e.json` lists the built paths (`packs/spells`); the source
  // repository keeps the same folders under `packs/pf2e/`.
  const packFolders = new Map(
    (system.packs ?? []).map((pack) => {
      const built = path.join(root, pack.path)
      const source = path.join(root, 'packs', 'pf2e', path.basename(pack.path))
      return [pack.name, fs.existsSync(built) ? built : source]
    }),
  )
  const packs = new Map()

  const language = {}
  for (const name of LANGUAGE_FILES) {
    const file = path.join(root, 'static', 'lang', name)
    if (fs.existsSync(file)) merge(language, readJson(file))
  }

  /**
   * A pack's documents: `byId` and `byName` maps, and `all` in file order.
   * Journal pages are also listed by `<journal id>.<page id>`.
   */
  function pack(name) {
    if (packs.has(name)) return packs.get(name)
    const byId = new Map()
    const byName = new Map()
    const all = []
    const folder = packFolders.get(name)
    if (folder) {
      for (const file of documentFiles(folder)) {
        const doc = readJson(file)
        if (!doc || typeof doc !== 'object' || !doc._id) continue
        all.push(doc)
        byId.set(doc._id, doc)
        if (!byName.has(doc.name)) byName.set(doc.name, doc)
        for (const page of doc.pages ?? []) {
          byId.set(`${doc._id}.${page._id}`, { ...page, journal: doc })
        }
      }
    }
    const result = {
      byId,
      byName,
      all,
      known: Boolean(folder) && fs.existsSync(folder),
    }
    packs.set(name, result)
    return result
  }

  /** A `PF2E.Foo.Bar` string from the language files, or null. */
  function localize(key) {
    let at = language
    for (const part of String(key).split('.')) {
      if (!at || typeof at !== 'object' || !(part in at)) return null
      at = at[part]
    }
    return typeof at === 'string' ? at : null
  }

  /**
   * The document a compendium UUID names, with its pack and type:
   * `Compendium.pf2e.<pack>.<Type>.<id or name>[.JournalEntryPage.<id>][#anchor]`.
   *
   * @returns {{ pack: string, type: string, doc: object, page?: object }|null}
   */
  function resolveUuid(uuid) {
    const plain = String(uuid ?? '')
      .split('#')[0]
      .trim()
    const match = plain.match(
      /^Compendium\.pf2e\.([^.]+)\.(Item|Actor|JournalEntry|RollTable|Macro)\.(.+)$/,
    )
    if (!match) return null
    const [, packName, type, rest] = match
    const docs = pack(packName)
    if (type === 'JournalEntry') {
      const pageMatch = rest.match(/^([^.]+)\.JournalEntryPage\.(.+)$/)
      if (pageMatch) {
        const page = docs.byId.get(`${pageMatch[1]}.${pageMatch[2]}`)
        return page ? { pack: packName, type, doc: page.journal, page } : null
      }
    }
    const doc = docs.byId.get(rest) ?? docs.byName.get(rest)
    return doc ? { pack: packName, type, doc } : null
  }

  return {
    root,
    pack,
    localize,
    resolveUuid,
    language,
    hasPack: (name) => packFolders.has(name),
    /** The packs `system.pf2e.json` lists, in its order: `{ name, type }`. */
    packList: () =>
      (system.packs ?? []).map((entry) => ({
        name: entry.name,
        type: entry.type,
      })),
  }
}
