/**
 * The rules library on disk: one JSON file per entry under `rulesRoot`
 * (`spell/fireball.json`, `rule/gm-screen/conditions.json`).
 *
 * At load every file is checked against the entry schema (a bad file is left
 * out and listed, never fatal), indexed for full-text search with MiniSearch,
 * and read for its links, which give each entry its "what links here" list.
 * Only a short summary of each entry stays in memory; `get` reads the file.
 *
 * The search index, summaries and links are cached in one file keyed by every
 * entry file's path, size and modified time, so a restart with no changes
 * skips the rebuild. A recursive file watcher picks up hand edits, new
 * homebrew files and re-imports while the server runs.
 */
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import MiniSearch from 'minisearch'
import { writeFileAtomic } from '../../core/safe-write.mjs'
import {
  bodyLinks,
  plainText,
} from '../../../public/js/shared/rules-format.mjs'
import { validateEntry } from './entry-schema.mjs'
import {
  createItemIndex,
  itemNameKey,
} from '../../../public/js/shared/item-names.mjs'
import {
  ALIASES_FILE,
  FOUNDRY_SUFFIX,
  IMPORT_FOLDER,
  MANIFEST_FILE,
} from './import/library-writer.mjs'

/** Bump when the cache's shape or the indexed fields change. */
const CACHE_VERSION = 1
/** Changes seen by the watcher before a whole reload is cheaper. */
const RELOAD_THRESHOLD = 200
const WATCH_DELAY_MS = 400
const CACHE_DELAY_MS = 5000

export const NOT_IMPORTED =
  'Rules library not imported. Run npm run rules:import.'

const SEARCH_OPTIONS = {
  fields: ['name', 'aliases', 'traits', 'text'],
  storeFields: [],
  searchOptions: {
    boost: { name: 6, aliases: 4, traits: 2 },
    prefix: true,
    fuzzy: 0.15,
    combineWith: 'AND',
  },
}

/** Is this a file of entries (not the import's own files or a temp file)? */
function isEntryFile(relative) {
  if (!relative.endsWith('.json')) return false
  if (relative.endsWith(FOUNDRY_SUFFIX)) return false
  const parts = relative.split('/')
  if (parts[0] === IMPORT_FOLDER) return false
  return !parts.some((part) => part.startsWith('.'))
}

function walk(root) {
  const out = []
  const visit = (folder, prefix) => {
    let items
    try {
      items = fs.readdirSync(folder, { withFileTypes: true })
    } catch {
      return
    }
    for (const item of items) {
      const relative = prefix ? `${prefix}/${item.name}` : item.name
      if (item.isDirectory()) {
        if (!item.name.startsWith('.') && relative !== IMPORT_FOLDER) {
          visit(path.join(folder, item.name), relative)
        }
      } else if (isEntryFile(relative)) out.push(relative)
    }
  }
  visit(root, '')
  return out.sort()
}

/** Every link an entry makes: body text, abilities, and creature spells. */
export function entryLinks(entry) {
  const ids = new Set(bodyLinks(entry.body))
  for (const ability of entry.abilities ?? []) {
    for (const id of bodyLinks(ability.body)) ids.add(id)
  }
  for (const group of entry.spellcasting ?? []) {
    for (const rank of group.ranks ?? []) {
      for (const spell of rank.spells ?? []) if (spell.id) ids.add(spell.id)
    }
  }
  if (entry.basedOn) ids.add(entry.basedOn)
  ids.delete(entry.id)
  return [...ids]
}

/** The short form kept in memory and returned by search. */
export function entrySummary(entry) {
  const summary = { id: entry.id, kind: entry.kind, name: entry.name }
  if (Number.isFinite(entry.rank)) summary.rank = entry.rank
  if (Number.isFinite(entry.level)) summary.level = entry.level
  if (entry.subkind) summary.subkind = entry.subkind
  if (entry.rarity && entry.rarity !== 'common') summary.rarity = entry.rarity
  if (entry.actions) summary.actions = entry.actions
  if (entry.traits?.length) summary.traits = entry.traits
  if (entry.valued) summary.valued = true
  if (entry.group) summary.group = entry.group
  if (entry.source?.book) summary.book = entry.source.book
  if (entry.source?.remaster === false) summary.remaster = false
  if (!entry.source?.foundry) summary.homebrew = true
  return summary
}

/** The text MiniSearch indexes for an entry. */
function searchDocument(entry) {
  const parts = [entry.body]
  for (const ability of entry.abilities ?? [])
    parts.push(ability.name, ability.body)
  for (const strike of entry.strikes ?? []) parts.push(strike.name)
  for (const value of Object.values(entry.stats ?? {})) parts.push(value)
  return {
    id: entry.id,
    name: entry.name,
    aliases: (entry.aliases ?? []).join(' '),
    traits: (entry.traits ?? []).join(' ').replace(/-/g, ' '),
    text: plainText(parts.filter(Boolean).join('\n')),
  }
}

/** Lowercase name with spaces and punctuation folded, for exact matches. */
export function nameKey(text) {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/**
 * @param {object} options
 * @param {string} options.rulesRoot - Absolute library folder
 * @param {string} [options.cacheFile] - Where the search index is cached
 * @param {(level: string, message: string) => void} [options.log]
 */
export function createRulesLibrary({
  rulesRoot,
  cacheFile = null,
  log = () => {},
}) {
  let state = emptyState()
  let loading = null
  let watcher = null
  let pending = new Set()
  let watchTimer = null
  let cacheTimer = null

  function emptyState() {
    return {
      loaded: false,
      summaries: new Map(),
      /** id → ids it links to */
      links: new Map(),
      /** id → Set of ids that link to it */
      backlinks: new Map(),
      /** exact name key → ids */
      names: new Map(),
      /** relative path → id */
      paths: new Map(),
      problems: new Map(),
      aliases: {},
      manifest: null,
      search: new MiniSearch(SEARCH_OPTIONS),
      signature: null,
      /** The item name matcher, built on first use; null after a change. */
      itemIndex: null,
    }
  }

  const fileOf = (relative) => path.join(rulesRoot, ...relative.split('/'))
  const imported = () =>
    fs.existsSync(path.join(rulesRoot, IMPORT_FOLDER, MANIFEST_FILE))

  function readJson(file, fallback) {
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'))
    } catch {
      return fallback
    }
  }

  function signatureOf(files) {
    const hash = crypto.createHash('sha256')
    hash.update(`v${CACHE_VERSION}`)
    for (const relative of files) {
      try {
        const stat = fs.statSync(fileOf(relative))
        hash.update(`${relative}:${stat.size}:${stat.mtimeMs}\n`)
      } catch {
        hash.update(`${relative}:gone\n`)
      }
    }
    return hash.digest('hex')
  }

  /** Reads and checks one file. Returns the entry or records a problem. */
  function readEntry(target, relative) {
    let entry
    try {
      entry = JSON.parse(fs.readFileSync(fileOf(relative), 'utf8'))
    } catch (error) {
      target.problems.set(relative, `Not readable as JSON: ${error.message}`)
      return null
    }
    const problems = validateEntry(entry)
    if (problems.length) {
      target.problems.set(relative, problems.slice(0, 3).join('; '))
      return null
    }
    const expected = relative.replace(/\.json$/, '')
    if (entry.id !== expected) {
      target.problems.set(
        relative,
        `Its id is "${entry.id}", but a file at ${relative} must have the id "${expected}"`,
      )
      return null
    }
    target.problems.delete(relative)
    return entry
  }

  function addName(target, name, id) {
    const key = nameKey(name)
    if (!key) return
    const ids = target.names.get(key) ?? []
    if (!ids.includes(id)) ids.push(id)
    target.names.set(key, ids)
  }

  function removeName(target, name, id) {
    const key = nameKey(name)
    const ids = (target.names.get(key) ?? []).filter((item) => item !== id)
    if (ids.length) target.names.set(key, ids)
    else target.names.delete(key)
  }

  function setLinks(target, id, ids) {
    for (const old of target.links.get(id) ?? [])
      target.backlinks.get(old)?.delete(id)
    if (ids) {
      target.links.set(id, ids)
      for (const to of ids) {
        if (!target.backlinks.has(to)) target.backlinks.set(to, new Set())
        target.backlinks.get(to).add(id)
      }
    } else target.links.delete(id)
  }

  /** Adds or replaces one entry in a state. */
  function putEntry(target, relative, entry, aliases = []) {
    const old = target.summaries.get(entry.id)
    if (old) {
      target.search.discard(entry.id)
      removeName(target, old.name, entry.id)
      for (const alias of old.aliasNames ?? [])
        removeName(target, alias, entry.id)
    }
    target.itemIndex = null
    const summary = entrySummary(entry)
    if (entry.aliases?.length) summary.aliasNames = entry.aliases
    target.summaries.set(entry.id, summary)
    target.paths.set(relative, entry.id)
    target.search.add(searchDocument(entry))
    addName(target, entry.name, entry.id)
    for (const alias of [...(entry.aliases ?? []), ...aliases])
      addName(target, alias, entry.id)
    setLinks(target, entry.id, entryLinks(entry))
  }

  function dropPath(target, relative) {
    const id = target.paths.get(relative)
    target.paths.delete(relative)
    target.problems.delete(relative)
    if (!id) return
    target.itemIndex = null
    const old = target.summaries.get(id)
    if (old) {
      target.search.discard(id)
      removeName(target, old.name, id)
      for (const alias of old.aliasNames ?? []) removeName(target, alias, id)
    }
    target.summaries.delete(id)
    setLinks(target, id, null)
  }

  function readMeta(target) {
    target.aliases = readJson(
      path.join(rulesRoot, IMPORT_FOLDER, ALIASES_FILE),
      {},
    )
    const manifest = readJson(
      path.join(rulesRoot, IMPORT_FOLDER, MANIFEST_FILE),
      null,
    )
    target.manifest = manifest && {
      ref: manifest.ref,
      importedAt: manifest.importedAt,
    }
  }

  function fromCache(files, signature) {
    if (!cacheFile) return null
    const cache = readJson(cacheFile, null)
    if (
      !cache ||
      cache.version !== CACHE_VERSION ||
      cache.signature !== signature
    ) {
      return null
    }
    try {
      const next = emptyState()
      next.search = MiniSearch.loadJSON(cache.search, SEARCH_OPTIONS)
      for (const summary of cache.summaries)
        next.summaries.set(summary.id, summary)
      next.paths = new Map(cache.paths)
      next.problems = new Map(cache.problems)
      for (const [id, ids] of cache.links) setLinks(next, id, ids)
      for (const summary of cache.summaries) {
        addName(next, summary.name, summary.id)
        for (const alias of summary.aliasNames ?? [])
          addName(next, alias, summary.id)
      }
      next.signature = signature
      return next
    } catch (error) {
      log(
        'warn',
        `The rules search cache could not be read, rebuilding: ${error.message}`,
      )
      return null
    }
  }

  function writeCache() {
    if (!cacheFile || !state.loaded) return
    try {
      fs.mkdirSync(path.dirname(cacheFile), { recursive: true })
      const files = walk(rulesRoot)
      const cache = {
        version: CACHE_VERSION,
        signature: signatureOf(files),
        search: JSON.stringify(state.search),
        summaries: [...state.summaries.values()],
        paths: [...state.paths],
        problems: [...state.problems],
        links: [...state.links],
      }
      writeFileAtomic(cacheFile, JSON.stringify(cache))
    } catch (error) {
      log(
        'warn',
        `The rules search cache could not be written: ${error.message}`,
      )
    }
  }

  function scheduleCache() {
    clearTimeout(cacheTimer)
    cacheTimer = setTimeout(writeCache, CACHE_DELAY_MS)
    cacheTimer.unref?.()
  }

  /** Reads the whole library (or its cache) into a fresh state. */
  function loadNow() {
    const started = Date.now()
    if (!imported() && !fs.existsSync(rulesRoot)) {
      state = emptyState()
      state.loaded = true
      return state
    }
    const files = walk(rulesRoot)
    const signature = signatureOf(files)
    let next = fromCache(files, signature)
    const cached = Boolean(next)
    if (!next) {
      next = emptyState()
      for (const relative of files) {
        const entry = readEntry(next, relative)
        if (!entry) continue
        if (next.summaries.has(entry.id)) {
          next.problems.set(
            relative,
            `Another file already has the id ${entry.id}`,
          )
          continue
        }
        putEntry(next, relative, entry)
      }
      next.signature = signature
    }
    readMeta(next)
    next.loaded = true
    state = next
    log(
      'info',
      `Rules library: ${state.summaries.size} entries${cached ? ' (from the cache)' : ''} in ${Date.now() - started} ms` +
        (state.problems.size ? `, ${state.problems.size} files left out` : ''),
    )
    if (!cached) scheduleCache()
    return state
  }

  /** Loads in the background; resolves once the library can answer. */
  function load() {
    loading ??= new Promise((resolve) => {
      setImmediate(() => {
        try {
          loadNow()
        } catch (error) {
          log(
            'error',
            `The rules library could not be loaded: ${error.message}`,
          )
          state = emptyState()
          state.loaded = true
        }
        loading = null
        resolve()
      })
    })
    return loading
  }

  function applyChanges() {
    const changed = [...pending]
    pending = new Set()
    if (!state.loaded) return
    if (
      changed.some((relative) => relative.startsWith(`${IMPORT_FOLDER}/`)) ||
      changed.length > RELOAD_THRESHOLD
    ) {
      // A re-import (or a big change): read it all again.
      loadNow()
      return
    }
    for (const relative of changed) {
      if (!isEntryFile(relative)) continue
      if (!fs.existsSync(fileOf(relative))) {
        dropPath(state, relative)
        continue
      }
      const entry = readEntry(state, relative)
      if (!entry) {
        dropPath(state, relative)
        state.problems.set(
          relative,
          state.problems.get(relative) ?? 'Unreadable',
        )
        continue
      }
      const holder = [...state.paths].find(
        ([other, id]) => id === entry.id && other !== relative,
      )
      if (holder) {
        state.problems.set(
          relative,
          `Another file already has the id ${entry.id}`,
        )
        continue
      }
      putEntry(state, relative, entry)
    }
    log('info', `Rules library: ${changed.length} changed files read again`)
    scheduleCache()
  }

  function startWatching() {
    if (watcher || !fs.existsSync(rulesRoot)) return
    try {
      watcher = fs.watch(rulesRoot, { recursive: true }, (event, name) => {
        if (!name) return
        const relative = String(name).split(path.sep).join('/')
        if (relative.split('/').pop().startsWith('.')) return
        pending.add(relative)
        clearTimeout(watchTimer)
        watchTimer = setTimeout(applyChanges, WATCH_DELAY_MS)
      })
      watcher.on('error', (error) =>
        log('warn', `Rules folder watcher stopped: ${error.message}`),
      )
    } catch (error) {
      log(
        'warn',
        `The rules folder cannot be watched for changes: ${error.message}`,
      )
    }
  }

  // -------------------------------------------------------------------------
  // Reading
  // -------------------------------------------------------------------------

  /** The current id for an id or an old alias. */
  function resolveId(id) {
    if (state.summaries.has(id)) return id
    const alias = state.aliases[id]
    return alias && state.summaries.has(alias) ? alias : null
  }

  /** The full entry, read from its file, or null. */
  function get(id) {
    const current = resolveId(id)
    if (!current) return null
    try {
      return JSON.parse(fs.readFileSync(fileOf(`${current}.json`), 'utf8'))
    } catch {
      return null
    }
  }

  /** An entry's summary, with how many entries link to it (`backlinks`). */
  function summary(id) {
    const current = resolveId(id)
    const found = current ? stripSummary(state.summaries.get(current)) : null
    if (!found) return null
    return { ...found, backlinks: state.backlinks.get(current)?.size ?? 0 }
  }

  function stripSummary(item) {
    if (!item) return item
    const { aliasNames, ...rest } = item
    return rest
  }

  function backlinks(id) {
    const current = resolveId(id) ?? id
    return [...(state.backlinks.get(current) ?? [])]
      .map((from) => stripSummary(state.summaries.get(from)))
      .filter(Boolean)
      .sort(
        (a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name),
      )
  }

  /**
   * Full-text search. Exact name (or alias) matches come first, then
   * MiniSearch's ranking. With no words, lists entries matching the filters
   * by name.
   *
   * @param {object} query
   * @param {string} [query.q]
   * @param {string|string[]} [query.kind] - entry kinds (an array, or
   *   comma-separated), `homebrew` among them for the entries not from
   *   Foundry; none means every kind
   * @param {number} [query.level] - Spell rank or creature level
   * @param {string} [query.trait]
   * @param {boolean} [query.remaster] - false hides nothing; true hides legacy
   * @param {number} [query.limit]
   */
  function search({ q = '', kind, level, trait, remaster, limit = 50 } = {}) {
    const kinds = (Array.isArray(kind) ? kind : String(kind ?? '').split(','))
      .map((k) => k.trim())
      .filter(Boolean)
    const keep = (item) =>
      item &&
      // `homebrew` lists the entries not from Foundry, of any kind.
      (!kinds.length ||
        kinds.includes(item.kind) ||
        (kinds.includes('homebrew') && item.homebrew)) &&
      (level === undefined ||
        level === null ||
        (item.rank ?? item.level) === level) &&
      (!trait || (item.traits ?? []).includes(trait)) &&
      (!remaster || item.remaster !== false)
    const words = String(q).trim()
    let results
    if (!words) {
      results = [...state.summaries.values()]
        .filter(keep)
        .sort((a, b) => a.name.localeCompare(b.name))
    } else {
      const exact = (state.names.get(nameKey(words)) ?? [])
        .map((id) => state.summaries.get(id))
        .filter(keep)
      const seen = new Set(exact.map((item) => item.id))
      const ranked = state.search
        .search(words)
        .map((hit) => state.summaries.get(hit.id))
        .filter((item) => keep(item) && !seen.has(item.id))
      results = [...exact, ...ranked]
    }
    return {
      total: results.length,
      results: results
        .slice(0, Math.max(1, Math.min(500, limit)))
        .map(stripSummary),
    }
  }

  /** Unmatched item names already logged, so each is logged once. */
  const loggedUnmatched = new Set()

  /**
   * The item entry each name links to, or null: matched case-insensitively,
   * the remaster entry first (see `public/js/shared/item-names.mjs`). Logs
   * each name that matches nothing the first time it is asked for.
   */
  function itemIds(names) {
    state.itemIndex ??= createItemIndex(state.summaries.values())
    const links = {}
    for (const name of names) {
      links[name] = state.itemIndex.idFor(name)
      const key = itemNameKey(name)
      if (!links[name] && key && !loggedUnmatched.has(key)) {
        loggedUnmatched.add(key)
        log('info', `No item entry named "${name}"; it shows as plain text`)
      }
    }
    return links
  }

  function status() {
    const kinds = {}
    for (const item of state.summaries.values())
      kinds[item.kind] = (kinds[item.kind] ?? 0) + 1
    return {
      imported: state.summaries.size > 0 || imported(),
      loading: !state.loaded,
      entries: state.summaries.size,
      kinds,
      ref: state.manifest?.ref ?? null,
      importedAt: state.manifest?.importedAt ?? null,
      problems: [...state.problems]
        .slice(0, 50)
        .map(([file, problem]) => ({ file, problem })),
      problemCount: state.problems.size,
    }
  }

  return {
    rulesRoot,
    load,
    loadNow,
    get,
    summary,
    resolveId,
    backlinks,
    search,
    itemIds,
    status,
    isLoaded: () => state.loaded,
    /**
     * Picks up a library imported while the server runs: the folder may not
     * have existed at startup, so there was nothing to watch.
     */
    refreshIfImported() {
      if (state.loaded && state.summaries.size === 0 && imported()) {
        loadNow()
        startWatching()
      }
    },
    isImported: () => state.summaries.size > 0,
    watch() {
      startWatching()
    },
    /** For tests: apply watcher changes now. */
    flush() {
      clearTimeout(watchTimer)
      applyChanges()
    },
    notice(relative) {
      pending.add(relative)
    },
    writeCache,
    close() {
      watcher?.close()
      watcher = null
      clearTimeout(watchTimer)
      clearTimeout(cacheTimer)
    },
  }
}

/**
 * Creates the library, loads it and, when asked, follows changes on disk.
 * @param {Parameters<typeof createRulesLibrary>[0] & { watch?: boolean }} options
 */
export function openRulesLibrary(options) {
  const library = createRulesLibrary(options)
  library.load().then(() => {
    if (options.watch) library.watch()
  })
  return library
}
