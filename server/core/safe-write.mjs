/**
 * Safe file writes: a temp file in the same folder renamed over the target,
 * and a queue that runs writes to the same file one at a time.
 */
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'

/**
 * Writes `text` to `file` so that a crash leaves either the old contents or
 * the new ones, never part of each: the text goes to a temp file beside the
 * target, is flushed to disk, then renamed over it in one step.
 *
 * @param {string} file - Absolute path
 * @param {string} text
 */
export function writeFileAtomic(file, text) {
  const dir = path.dirname(file)
  const temp = path.join(
    dir,
    `.${path.basename(file)}.${crypto.randomBytes(6).toString('hex')}.tmp`,
  )
  let fd = null
  try {
    fd = fs.openSync(temp, 'wx', 0o644)
    fs.writeFileSync(fd, text, 'utf8')
    fs.fsyncSync(fd)
    fs.closeSync(fd)
    fd = null
    fs.renameSync(temp, file)
  } catch (error) {
    if (fd !== null) {
      try {
        fs.closeSync(fd)
      } catch {
        // Already closed or never opened: nothing to tidy.
      }
    }
    fs.rmSync(temp, { force: true })
    throw error
  }
}

/**
 * A queue per file: tasks for the same path run one after another, tasks for
 * different paths run side by side. A failed task does not stop the next.
 *
 * @returns {{ run: <T>(file: string, task: () => T | Promise<T>) => Promise<T> }}
 */
export function createFileQueue() {
  /** absolute path → promise of the last queued task */
  const tails = new Map()

  function run(file, task) {
    const key = path.resolve(file)
    const previous = tails.get(key) ?? Promise.resolve()
    const result = previous.then(
      () => task(),
      () => task(),
    )
    // The tail never rejects, so one failure does not poison the queue.
    const tail = result.then(
      () => {},
      () => {},
    )
    tails.set(key, tail)
    tail.then(() => {
      if (tails.get(key) === tail) tails.delete(key)
    })
    return result
  }

  return { run }
}
