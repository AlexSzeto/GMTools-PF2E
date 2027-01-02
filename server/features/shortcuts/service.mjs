/**
 * Keyboard shortcuts that open top menu entries: which combination opens
 * which entry, kept in config.json as `shortcuts.menu` (entry id →
 * combination) so every browser on the network gets the same ones.
 */
import fs from 'fs'
import { CONFIG_PATH } from '../../core/paths.mjs'
import {
  comboProblem,
  normalizeCombo,
} from '../../../public/js/shared/key-combo.mjs'
import {
  hardKeyClash,
  PAGE_NAMES,
  shareAPage,
} from '../../../public/js/shared/shortcut-pages.mjs'

/** A menu entry id as the workspace registers them ("rules", "panel:settings"). */
const ENTRY_ID = /^[\w:-]+$/

/**
 * Writes the menu shortcuts into config.json as `shortcuts.menu`, keeping
 * everything else in the file as it is. Written to a temporary file first so
 * a crash can't leave half a file.
 *
 * @param {Record<string, string>} menu
 * @param {string} [configPath]
 */
export function saveMenuShortcuts(menu, configPath = CONFIG_PATH) {
  const raw = JSON.parse(fs.readFileSync(configPath, 'utf8'))
  raw.shortcuts = { ...(raw.shortcuts ?? {}), menu }
  const temp = `${configPath}.tmp`
  fs.writeFileSync(temp, JSON.stringify(raw, null, 2) + '\n')
  fs.renameSync(temp, configPath)
}

/** An error the router turns into a response with `status`. */
function refusal(status, message, extra = {}) {
  return Object.assign(new Error(message), { status, ...extra })
}

/**
 * @param {{
 *   shortcuts?: { menu?: Record<string, string> },
 *   save?: (menu: Record<string, string>) => void,
 * }} deps `shortcuts` is the loaded config's section; `save` persists a
 *   changed map (config.json by default).
 */
export function createShortcutService({
  shortcuts = {},
  save = saveMenuShortcuts,
} = {}) {
  let menu = { ...(shortcuts.menu ?? {}) }

  const checkEntry = (entry) => {
    if (typeof entry !== 'string' || !ENTRY_ID.test(entry)) {
      throw refusal(400, 'Say which menu entry the shortcut opens')
    }
  }

  const commit = (next) => {
    save(next)
    menu = next
    return list()
  }

  /** @returns {{ menu: Record<string, string> }} */
  function list() {
    return { menu: { ...menu } }
  }

  /**
   * Binds a combination to a menu entry, replacing the entry's old one.
   * Nothing is taken over silently: a combination one of the entry's pages
   * already uses for a hard-coded key (`hardKeyClash`) is refused (409), and
   * so is one another entry on a page this one is on has (409, with `entry`
   * naming it; shared entries are on both pages). Entries on different pages
   * may have the same combination.
   *
   * @param {string} entry
   * @param {string} keys
   */
  function bind(entry, keys) {
    checkEntry(entry)
    const problem = comboProblem(keys)
    if (problem) throw refusal(400, problem)
    const combo = normalizeCombo(keys)
    const hard = hardKeyClash(entry, combo)
    if (hard) {
      throw refusal(
        409,
        `${combo} is kept by ${PAGE_NAMES[hard.page]}: ${hard.does}.`,
      )
    }
    const holder = Object.keys(menu).find(
      (id) => id !== entry && menu[id] === combo && shareAPage(id, entry),
    )
    if (holder) {
      throw refusal(409, `${combo} already opens ${holder}.`, {
        entry: holder,
        keys: combo,
      })
    }
    return commit({ ...menu, [entry]: combo })
  }

  /** Removes a menu entry's shortcut; one without a shortcut is left alone. */
  function unbind(entry) {
    checkEntry(entry)
    if (!(entry in menu)) return list()
    const { [entry]: _removed, ...rest } = menu
    return commit(rest)
  }

  return { list, bind, unbind }
}
