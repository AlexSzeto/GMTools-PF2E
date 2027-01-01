/**
 * Per-document history: earlier versions of each document kept in a hidden
 * `.history` folder beside `docs/` in the campaign folder, so the document
 * list never shows them.
 *
 * `.history/<document path without .md>/<timestamp>--<reason>.md`
 */
import fs from 'fs'
import path from 'path'
import { writeFileAtomic } from '../../core/safe-write.mjs'
import { CampaignPathError } from './errors.mjs'

/** Versions kept per document; older ones are dropped. */
export const HISTORY_LIMIT = 10

/** Why a version was kept. */
export const HISTORY_REASONS = [
  'earlier',
  'before-overwrite',
  'before-restore',
  'before-delete',
]

const ID_PATTERN =
  /^(\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z)(?:-(\d+))?--([a-z-]+)$/

/** `2026-12-15T21:05:00.000Z` → `2026-12-15T21-05-00-000Z` (safe in file names). */
function stampOf(date) {
  return date.toISOString().replace(/[:.]/g, '-')
}

/** The ISO time a history id was saved at. */
function savedAtOf(id) {
  const stamp = ID_PATTERN.exec(id)?.[1]
  if (!stamp) return null
  return stamp.replace(/T(\d\d)-(\d\d)-(\d\d)-(\d{3})Z$/, 'T$1:$2:$3.$4Z')
}

/**
 * @param {{ getFolder: () => string, now?: () => Date, root?: string, ext?: string }} deps
 *   `getFolder` returns the campaign folder; `root` is the hidden folder the
 *   versions go in (`.history` for documents) and `ext` the extension of the
 *   files kept (`.md` for documents, `.json` for battle maps)
 */
export function createDocumentHistory({
  getFolder,
  now = () => new Date(),
  root = '.history',
  ext = '.md',
}) {
  /** The history folder of one record (not created). */
  function folderOf(docPath) {
    const base = path.join(getFolder(), root)
    const dir = path.resolve(base, String(docPath).replace(/\.md$/i, ''))
    if (!dir.startsWith(base + path.sep)) {
      throw new CampaignPathError('Path is outside the campaign folder')
    }
    return dir
  }

  /** Ids of a document's versions, newest first. */
  function ids(docPath) {
    const dir = folderOf(docPath)
    if (!fs.existsSync(dir)) return []
    return fs
      .readdirSync(dir)
      .filter((name) => name.endsWith(ext))
      .map((name) => name.slice(0, -ext.length))
      .filter((id) => ID_PATTERN.test(id))
      .sort()
      .reverse()
  }

  /** Absolute file of one version, refusing ids that are not ours. */
  function fileOf(docPath, id) {
    if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
      throw new CampaignPathError('No such version', 404)
    }
    const file = path.join(folderOf(docPath), `${id}${ext}`)
    if (!fs.existsSync(file))
      throw new CampaignPathError('No such version', 404)
    return file
  }

  /**
   * A document's kept versions, newest first. `size` is in bytes; `chars`
   * counts characters (code points), so an accented letter or emoji is one.
   * @returns {{ id: string, savedAt: string, reason: string, size: number, chars: number }[]}
   */
  function list(docPath) {
    const dir = folderOf(docPath)
    return ids(docPath).map((id) => {
      const file = path.join(dir, `${id}${ext}`)
      return {
        id,
        savedAt: savedAtOf(id),
        reason: ID_PATTERN.exec(id)[3],
        size: fs.statSync(file).size,
        chars: [...fs.readFileSync(file, 'utf8')].length,
      }
    })
  }

  /** The text of one kept version. */
  function read(docPath, id) {
    return fs.readFileSync(fileOf(docPath, id), 'utf8')
  }

  /** Drops all but the newest `HISTORY_LIMIT` versions of a document. */
  function prune(docPath) {
    const dir = folderOf(docPath)
    for (const id of ids(docPath).slice(HISTORY_LIMIT)) {
      fs.rmSync(path.join(dir, `${id}${ext}`), { force: true })
    }
  }

  /**
   * Keeps `text` as a version of the document. When the newest kept version
   * already holds the same text, nothing new is written and its id is given.
   *
   * @param {string} docPath
   * @param {string} text
   * @param {string} reason - One of `HISTORY_REASONS`
   * @returns {string} The id of the version holding `text`
   */
  function snapshot(docPath, text, reason) {
    if (!HISTORY_REASONS.includes(reason)) {
      throw new Error(`Unknown history reason: ${reason}`)
    }
    const dir = folderOf(docPath)
    const newest = ids(docPath)[0]
    if (newest && read(docPath, newest) === text) return newest
    fs.mkdirSync(dir, { recursive: true })
    const stamp = stampOf(now())
    let id = `${stamp}--${reason}`
    for (let n = 2; fs.existsSync(path.join(dir, `${id}${ext}`)); n += 1) {
      id = `${stamp}-${n}--${reason}`
    }
    writeFileAtomic(path.join(dir, `${id}${ext}`), text)
    prune(docPath)
    return id
  }

  return { folderOf, list, read, snapshot, prune }
}
