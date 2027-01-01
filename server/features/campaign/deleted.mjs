/**
 * Deleted media: a file deleted from a campaign's library moves to the
 * campaign's `deleted/<kind>/` folder instead of being removed, so it can be
 * put back by hand.
 */
import fs from 'fs'
import path from 'path'

/** `file`, or `name-2.ext`, `name-3.ext`… when it is taken. */
function freeName(file) {
  if (!fs.existsSync(file)) return file
  const ext = path.extname(file)
  const stem = file.slice(0, file.length - ext.length)
  for (let n = 2; ; n++) {
    const next = `${stem}-${n}${ext}`
    if (!fs.existsSync(next)) return next
  }
}

/**
 * Move a library file to the campaign's `deleted/<kind>/` folder, keeping its
 * path under the library folder and adding a number to its name when that
 * name is already there.
 *
 * @param {string} campaignFolder - The campaign's folder
 * @param {'images'|'audio'|'tiles'|'props'|'battle-maps'} kind - The library folder the file came from
 * @param {string} file - The file's absolute path
 * @param {string} key - The file's path under the library folder, with `/`
 * @returns {string} Where it went, relative to the campaign folder, with `/`
 */
export function moveToDeleted(campaignFolder, kind, file, key) {
  const target = freeName(
    path.join(campaignFolder, 'deleted', kind, ...key.split('/')),
  )
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.renameSync(file, target)
  return path.relative(campaignFolder, target).split(path.sep).join('/')
}
