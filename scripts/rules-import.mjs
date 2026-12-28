#!/usr/bin/env node
/**
 * npm run rules:import [-- options]
 *
 * Builds the rules library (config.rules.rulesRoot) from the Foundry VTT
 * pf2e system at the commit pinned in config.rules.foundryRef. Hand edits in
 * the library are kept; see docs/rules.md.
 *
 * Options:
 *   --from <folder>   Read an existing pf2e checkout instead of fetching one
 *   --ref <commit>    Fetch this commit instead of config.rules.foundryRef
 *   --to <folder>     Write to this library folder instead of rulesRoot
 *   --dry-run         Report what would change without writing
 *
 * Without --from, the data is fetched with git into server/temp/foundry: a
 * shallow, sparse checkout of the packs, the language files and
 * system.pf2e.json (about 400 MB on disk), kept for the next run.
 */
import { execFileSync } from 'child_process'
import fs from 'fs'
import path from 'path'
import { loadConfig, resolveRulesRoot } from '../server/core/config.mjs'
import { PROJECT_ROOT } from '../server/core/paths.mjs'
import { runImport } from '../server/features/rules/import/import.mjs'
import { writeLibrary } from '../server/features/rules/import/library-writer.mjs'

const REPOSITORY = 'https://github.com/foundryvtt/pf2e.git'
const SPARSE_PATHS = ['/system.pf2e.json', '/packs/pf2e/', '/static/lang/']

function parseArgs(argv) {
  const options = { dryRun: false }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--dry-run') options.dryRun = true
    else if (arg === '--from') options.from = argv[++i]
    else if (arg === '--ref') options.ref = argv[++i]
    else if (arg === '--to') options.to = argv[++i]
    else if (arg === '--help' || arg === '-h') options.help = true
    else throw new Error(`Unknown option ${arg}`)
  }
  return options
}

function git(cwd, ...args) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  }).trim()
}

/** A sparse, shallow checkout of `ref` in `folder`, reused when already there. */
function fetchFoundry(folder, ref) {
  if (!/^[0-9a-f]{40}$/.test(ref)) {
    throw new Error(
      `config.rules.foundryRef must be a full 40-character commit id (got "${ref}")`,
    )
  }
  if (fs.existsSync(path.join(folder, '.git'))) {
    const head = git(folder, 'rev-parse', 'HEAD')
    if (head === ref) {
      console.log(`Using the Foundry data already in ${folder}`)
      return
    }
  } else {
    fs.mkdirSync(folder, { recursive: true })
    git(folder, 'init', '--quiet')
    git(folder, 'remote', 'add', 'origin', REPOSITORY)
    git(folder, 'config', 'core.sparseCheckout', 'true')
  }
  fs.writeFileSync(
    path.join(folder, '.git', 'info', 'sparse-checkout'),
    `${SPARSE_PATHS.join('\n')}\n`,
  )
  console.log(
    `Fetching Foundry pf2e ${ref.slice(0, 7)} (this takes a few minutes the first time)`,
  )
  git(folder, 'fetch', '--depth', '1', '--filter=blob:none', 'origin', ref)
  git(folder, 'checkout', '--quiet', '--force', 'FETCH_HEAD')
}

function main() {
  const options = parseArgs(process.argv.slice(2))
  if (options.help) {
    console.log(
      fs.readFileSync(new URL(import.meta.url), 'utf8').split('*/')[0],
    )
    return
  }
  const config = loadConfig()
  const ref = options.ref ?? config.rules?.foundryRef ?? ''
  let root = options.from && path.resolve(options.from)
  if (!root) {
    root = path.join(PROJECT_ROOT, 'server', 'temp', 'foundry')
    fetchFoundry(root, ref)
  }
  const rulesRoot = options.to
    ? path.resolve(options.to)
    : resolveRulesRoot(config)
  let usedRef = ref
  try {
    usedRef = git(root, 'rev-parse', 'HEAD')
  } catch {
    // Not a git checkout: keep the configured ref in the report.
  }

  const started = Date.now()
  const { entries, report } = runImport({
    root,
    ref: usedRef,
    log: console.log,
  })
  const result = writeLibrary({
    rulesRoot,
    entries,
    report,
    ref: usedRef,
    dryRun: options.dryRun,
  })
  const { changes } = result
  const kinds = Object.entries(report.byKind)
    .map(([kind, count]) => `${count} ${kind}`)
    .join(', ')
  console.log(`\n${entries.length} entries: ${kinds}`)
  console.log(
    `${changes.added.length} new, ${changes.updated.length} updated, ${changes.unchanged} unchanged, ` +
      `${changes.keptEdits.length} hand edits kept, ${changes.renamed.length} renamed, ` +
      `${changes.removed.length} no longer in Foundry`,
  )
  if (report.errors.length)
    console.log(`${report.errors.length} documents could not be read`)
  if (report.blocked.length) {
    console.log(
      `\nNothing was written: ${report.blocked.length} entries have problems.`,
    )
    for (const item of report.blocked.slice(0, 20)) {
      console.log(`- ${item.id}: ${item.problem} (${item.detail})`)
    }
    process.exitCode = 1
    return
  }
  console.log(
    result.written
      ? `Written to ${rulesRoot} in ${((Date.now() - started) / 1000).toFixed(1)} s. The report is in _import/report.md.`
      : 'Dry run: nothing was written.',
  )
}

try {
  main()
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
