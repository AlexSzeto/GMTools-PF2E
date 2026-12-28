/**
 * Writes an import into the rules library folder, one JSON file per entry
 * (`<rulesRoot>/spell/fireball.json`), without ever overwriting a hand edit.
 *
 * `_import/manifest.json` remembers what the importer last wrote to each path
 * (its hash and its Foundry document). On the next import, for each entry:
 *
 * - no file yet: written;
 * - file unchanged since the last import: replaced with the new version;
 * - file changed by hand, or a file the importer never wrote (homebrew): kept
 *   as it is, with the new version written beside it as
 *   `<slug>.foundry.json` and listed in the report;
 * - a Foundry document whose name changed: written under its new id, the old
 *   id kept in `_import/aliases.json` so links to it still resolve, and the
 *   old file removed only if it was not edited by hand.
 *
 * Entries no longer in Foundry are kept and listed as removed. Every write is
 * atomic, and nothing is written when the import has blocking problems.
 */
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { writeFileAtomic } from '../../../core/safe-write.mjs'

export const IMPORT_FOLDER = '_import'
export const MANIFEST_FILE = 'manifest.json'
export const ALIASES_FILE = 'aliases.json'
export const REPORT_FILE = 'report.md'
/** Suffix of the Foundry version written beside a hand-edited file. */
export const FOUNDRY_SUFFIX = '.foundry.json'

const hash = (text) => crypto.createHash('sha256').update(text).digest('hex')

/** An entry's file text: stable two-space JSON with a final newline. */
export function entryText(entry) {
  return `${JSON.stringify(entry, null, 2)}\n`
}

/** `spell/fireball` → `spell/fireball.json` (always with `/`). */
export function entryPath(id) {
  return `${id}.json`
}

/** The Foundry document behind an entry, as one string. */
function foundryKey(entry) {
  const foundry = entry.source?.foundry ?? {}
  if (foundry.pack && foundry.id) return `${foundry.pack}/${foundry.id}`
  if (foundry.key) return `lang/${foundry.key}`
  return null
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return fallback
  }
}

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8')
  } catch {
    return null
  }
}

function writeFile(root, relative, text) {
  const file = path.join(root, ...relative.split('/'))
  fs.mkdirSync(path.dirname(file), { recursive: true })
  writeFileAtomic(file, text)
}

function removeFile(root, relative) {
  fs.rmSync(path.join(root, ...relative.split('/')), { force: true })
}

/**
 * @param {object} options
 * @param {string} options.rulesRoot - Absolute library folder
 * @param {object[]} options.entries - From `runImport`
 * @param {object} options.report - From `runImport`
 * @param {string} options.ref - The Foundry commit imported
 * @param {boolean} [options.dryRun] - Work out the changes without writing
 * @param {() => Date} [options.now]
 * @returns {{ written: boolean, changes: object, reportText: string }}
 */
export function writeLibrary({
  rulesRoot,
  entries,
  report,
  ref,
  dryRun = false,
  now = () => new Date(),
}) {
  const manifestFile = path.join(rulesRoot, IMPORT_FOLDER, MANIFEST_FILE)
  const aliasesFile = path.join(rulesRoot, IMPORT_FOLDER, ALIASES_FILE)
  const previous = readJson(manifestFile, { files: {} })
  const previousFiles = previous.files ?? {}
  const aliases = readJson(aliasesFile, {})

  /** Foundry document → the path it was last written to */
  const previousPathByKey = new Map()
  for (const [relative, record] of Object.entries(previousFiles)) {
    if (record.foundry && !record.removed)
      previousPathByKey.set(record.foundry, relative)
  }

  const changes = {
    added: [],
    updated: [],
    unchanged: 0,
    keptEdits: [],
    renamed: [],
    removed: [],
  }
  const writes = []
  const removals = []
  const files = {}
  const live = new Set()

  for (const entry of entries) {
    const relative = entryPath(entry.id)
    const text = entryText(entry)
    const key = foundryKey(entry)
    const record = { hash: hash(text), foundry: key }
    live.add(relative)
    files[relative] = record

    const current = readText(path.join(rulesRoot, ...relative.split('/')))
    const last = previousFiles[relative]
    if (current === null) {
      writes.push([relative, text])
      changes.added.push(entry.id)
    } else if (current === text) {
      changes.unchanged++
    } else if (last && last.foundry === key && hash(current) === last.hash) {
      writes.push([relative, text])
      changes.updated.push(entry.id)
    } else {
      // Edited by hand, or a file of the user's own at this id.
      writes.push([relative.replace(/\.json$/, FOUNDRY_SUFFIX), text])
      record.hash = last?.hash ?? null
      record.edited = true
      changes.keptEdits.push(entry.id)
    }

    // A Foundry document whose id changed (renamed in Foundry).
    const oldPath = key && previousPathByKey.get(key)
    if (oldPath && oldPath !== relative) {
      const oldId = oldPath.replace(/\.json$/, '')
      aliases[oldId] = entry.id
      changes.renamed.push({ from: oldId, to: entry.id })
      const oldText = readText(path.join(rulesRoot, ...oldPath.split('/')))
      if (oldText !== null && hash(oldText) === previousFiles[oldPath].hash) {
        removals.push(oldPath)
      } else if (oldText !== null) {
        files[oldPath] = { ...previousFiles[oldPath], renamedTo: entry.id }
      }
    }
  }

  // Entries Foundry no longer has: kept, and remembered as removed.
  for (const [relative, record] of Object.entries(previousFiles)) {
    if (live.has(relative) || files[relative]) continue
    if (record.removed) {
      files[relative] = record
      continue
    }
    if (changes.renamed.some((item) => `${item.from}.json` === relative))
      continue
    files[relative] = { ...record, removed: true }
    changes.removed.push(relative.replace(/\.json$/, ''))
  }

  // Sidecars no longer needed: the edit was undone or the entry is gone.
  for (const [relative, record] of Object.entries(previousFiles)) {
    if (!record.edited || files[relative]?.edited) continue
    removals.push(relative.replace(/\.json$/, FOUNDRY_SUFFIX))
  }

  // An alias never hides a live entry, and chains point at the newest id.
  for (const relative of live) delete aliases[relative.replace(/\.json$/, '')]
  for (const [from, to] of Object.entries(aliases)) {
    let target = to
    for (let hops = 0; aliases[target] && hops < 20; hops++)
      target = aliases[target]
    aliases[from] = target
  }

  const manifest = {
    ref,
    importedAt: now().toISOString(),
    files: Object.fromEntries(
      Object.entries(files).sort(([a], [b]) => a.localeCompare(b)),
    ),
  }
  const reportText = reportMarkdown({
    report,
    changes,
    ref,
    at: manifest.importedAt,
    dryRun,
  })

  if (report.blocked?.length || dryRun) {
    return { written: false, changes, reportText }
  }

  for (const [relative, text] of writes) writeFile(rulesRoot, relative, text)
  for (const relative of removals) removeFile(rulesRoot, relative)
  writeFile(
    rulesRoot,
    `${IMPORT_FOLDER}/${ALIASES_FILE}`,
    `${JSON.stringify(Object.fromEntries(Object.entries(aliases).sort()), null, 2)}\n`,
  )
  writeFile(rulesRoot, `${IMPORT_FOLDER}/${REPORT_FILE}`, reportText)
  // The manifest goes last: an interrupted import is redone from the old one.
  writeFile(
    rulesRoot,
    `${IMPORT_FOLDER}/${MANIFEST_FILE}`,
    `${JSON.stringify(manifest, null, 2)}\n`,
  )
  return { written: true, changes, reportText }
}

function list(items, limit = 200) {
  if (!items.length) return '- None\n'
  const shown = items.slice(0, limit).map((item) => `- ${item}`)
  if (items.length > limit) shown.push(`- … and ${items.length - limit} more`)
  return `${shown.join('\n')}\n`
}

/** The import report a person reads: `_import/report.md`. */
export function reportMarkdown({ report, changes, ref, at, dryRun }) {
  const lines = []
  lines.push(`# Rules import${dryRun ? ' (dry run, nothing written)' : ''}`)
  lines.push('')
  lines.push(`Foundry pf2e commit \`${ref || 'unknown'}\`, imported ${at}.`)
  lines.push('')
  if (report.blocked?.length) {
    lines.push('## Not written: problems to fix first')
    lines.push('')
    lines.push(
      list(
        report.blocked.map(
          (item) => `${item.id}: ${item.problem} (${item.detail})`,
        ),
      ),
    )
  }
  lines.push('## Entries')
  lines.push('')
  lines.push('| Kind | Entries |')
  lines.push('| --- | --- |')
  for (const [kind, count] of Object.entries(report.byKind ?? {})) {
    lines.push(`| ${kind} | ${count} |`)
  }
  lines.push('')
  lines.push(
    `${changes.added.length} new, ${changes.updated.length} updated, ${changes.unchanged} unchanged.`,
  )
  lines.push('')
  lines.push('## Hand edits kept')
  lines.push('')
  lines.push(
    "These files were changed by hand, or are your own. They were left alone, and Foundry's version is beside each one as `<name>.foundry.json`.",
  )
  lines.push('')
  lines.push(list(changes.keptEdits))
  lines.push('## Renamed in Foundry')
  lines.push('')
  lines.push(list(changes.renamed.map((item) => `${item.from} → ${item.to}`)))
  lines.push('## No longer in Foundry (kept)')
  lines.push('')
  lines.push(list(changes.removed))
  if (report.errors?.length) {
    lines.push('## Documents that could not be read')
    lines.push('')
    lines.push(
      list(report.errors.map((item) => `${item.document}: ${item.message}`)),
    )
  }
  if (report.items?.total) {
    const { total, matched, unmatched } = report.items
    lines.push('## Creature items with no item entry')
    lines.push('')
    lines.push(
      `${matched.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} items carried by creatures (${Math.round((matched / total) * 100)}%) match an item entry by name and link to it. These names match none, so they show as plain text (creatures carrying each):`,
    )
    lines.push('')
    lines.push(
      list(
        unmatched.map(([name, count]) => `${name} (${count})`),
        5000,
      ),
    )
  }
  if (report.itemTraits?.length) {
    lines.push('## Item traits with no trait entry')
    lines.push('')
    lines.push(
      'Items carry these traits, but the language files describe none of them, so they show unlinked (items carrying each):',
    )
    lines.push('')
    lines.push(
      list(report.itemTraits.map(([trait, count]) => `${trait} (${count})`)),
    )
  }
  lines.push('## Damage text not linked to its roll')
  lines.push('')
  lines.push(
    "The prose of these spells doesn't contain their damage formula as written, so the text stays as it is and the rank picker changes only the roll.",
  )
  lines.push('')
  lines.push(list([...new Set(report.unbound ?? [])].sort()))
  lines.push('## Notes from the conversion')
  lines.push('')
  lines.push('| What | Count | Examples |')
  lines.push('| --- | --- | --- |')
  for (const item of report.warnings ?? []) {
    const examples = item.examples
      .map((text) => `\`${text.replace(/[|`]/g, ' ')}\``)
      .join(', ')
    lines.push(`| ${item.name} | ${item.count} | ${examples} |`)
  }
  if (report.unknownTags?.length) {
    lines.push('')
    lines.push(
      `HTML tags kept as plain text: ${report.unknownTags.map(([tag, count]) => `${tag} (${count})`).join(', ')}.`,
    )
  }
  lines.push('')
  return `${lines.join('\n')}`
}
