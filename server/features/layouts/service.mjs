/**
 * Saved layouts: what is open in the workspace and where, kept by name in
 * the campaign's data.json under `layouts`, each
 * `{ id, name, session, layout, locked? }`. `session` is null for a global
 * layout (offered in every session) or the id of the one session it belongs
 * to. A `locked` layout is a preview and template: saves into it are dropped,
 * so its contents stay as they were when it was locked.
 * Each session remembers the layout it has open (`layout` on its entry in
 * `sessions`), and the workspace saves into that one as it changes.
 *
 * The first use moves the layout gm-data.json kept before layouts belonged
 * to the campaign into a global layout named "Default".
 */
import crypto from 'crypto'
import { log } from '../../core/logger.mjs'
import { createCampaignDataFile } from '../campaign/data-file.mjs'
import { checkLayout, LayoutError } from './sanitizer.mjs'

/** The name of the layout made from the one gm-data held. */
export const FIRST_LAYOUT_NAME = 'Default'

/** An empty workspace. */
const emptyLayout = () => ({ columns: [], floating: [], grid: [], panels: [] })

const copy = (value) => JSON.parse(JSON.stringify(value))

/**
 * @param {{
 *   campaign: { getFolder: () => string },
 *   gmData: { get: () => object },
 *   sessions: { current: () => { id: string } },
 *   makeId?: () => string,
 * }} deps
 */
export function createLayoutService({
  campaign,
  gmData,
  sessions,
  makeId = () => `layout-${crypto.randomUUID()}`,
}) {
  const dataFile = createCampaignDataFile(campaign, 'layouts')

  const layoutsOf = (data) =>
    (Array.isArray(data.layouts) ? data.layouts : []).filter(
      (l) => l && typeof l === 'object' && typeof l.id === 'string' && l.id,
    )

  const visibleIn = (sessionId) => (layout) =>
    layout.session == null || layout.session === sessionId

  const sessionEntry = (data, sessionId) =>
    (Array.isArray(data.sessions) ? data.sessions : []).find(
      (s) => s?.id === sessionId,
    )

  /**
   * Makes sure the current session has a layout it can see, and returns
   * data.json opened for a write with that layout picked out.
   */
  function open() {
    const sessionId = sessions.current().id
    const file = dataFile.read({ forWrite: true })
    const { data } = file
    let changed = false
    if (layoutsOf(data).length === 0) {
      const old = gmData.get().layout
      data.layouts = [
        {
          id: makeId(),
          name: FIRST_LAYOUT_NAME,
          session: null,
          layout: old && typeof old === 'object' ? copy(old) : emptyLayout(),
        },
      ]
      changed = true
      log(
        'layouts',
        'info',
        'Made the Default layout from the one gm-data held',
      )
    }
    const visible = layoutsOf(data).filter(visibleIn(sessionId))
    const entry = sessionEntry(data, sessionId)
    let current = visible.find((l) => l.id === entry?.layout)
    if (!current) {
      current = visible[0]
      if (!current) {
        // Every layout belongs to other sessions: start this one empty.
        current = {
          id: makeId(),
          name: FIRST_LAYOUT_NAME,
          session: null,
          layout: emptyLayout(),
        }
        data.layouts = [...data.layouts, current]
      }
      if (entry) entry.layout = current.id
      changed = true
    }
    // What `open` made is kept even when the change after it is refused.
    if (changed) dataFile.write(file)
    return { file, data, sessionId, entry, current }
  }

  /** Writes data.json after a change. */
  function close(opened, changed = false) {
    if (changed) dataFile.write(opened.file)
  }

  const summary = (layout) => ({
    id: layout.id,
    name: layout.name,
    global: layout.session == null,
    ...(layout.locked === true && { locked: true }),
  })

  /** @returns {object} The open layout's contents */
  function current() {
    const opened = open()
    close(opened)
    return opened.current.layout ?? emptyLayout()
  }

  /**
   * Saves the workspace into the open layout. A locked one keeps what it
   * holds, and that is the answer.
   */
  function saveCurrent(layout) {
    checkLayout(layout)
    const opened = open()
    if (opened.current.locked === true) {
      close(opened)
      return opened.current.layout ?? emptyLayout()
    }
    opened.current.layout = layout
    close(opened, true)
    return layout
  }

  /**
   * The layouts the current session can see, global ones and its own, and
   * the open one's id.
   * @returns {{ layouts: { id: string, name: string, global: boolean }[], current: string }}
   */
  function list() {
    const opened = open()
    close(opened)
    return {
      layouts: layoutsOf(opened.data)
        .filter(visibleIn(opened.sessionId))
        .map(summary),
      current: opened.current.id,
    }
  }

  function findVisible(opened, id) {
    const layout = layoutsOf(opened.data)
      .filter(visibleIn(opened.sessionId))
      .find((l) => l.id === id)
    if (!layout) throw new LayoutError('No such layout', 404)
    return layout
  }

  function makeCurrent(opened, layout) {
    if (opened.entry) opened.entry.layout = layout.id
  }

  /**
   * Saves a new layout and opens it: `layout` holds its contents (the open
   * layout's when left out); `global` false keeps it to this session.
   */
  function create({ name, global = true, layout }) {
    if (layout !== undefined) checkLayout(layout)
    const opened = open()
    const made = {
      id: makeId(),
      name: name.trim(),
      session: global ? null : opened.sessionId,
      layout: copy(layout ?? opened.current.layout ?? emptyLayout()),
    }
    opened.data.layouts = [...layoutsOf(opened.data), made]
    makeCurrent(opened, made)
    close(opened, true)
    return summary(made)
  }

  /** Renames a layout, makes it global or this session's own, or locks it. */
  function update(id, { name, global, locked }) {
    const opened = open()
    const layout = findVisible(opened, id)
    if (name !== undefined) layout.name = name.trim()
    if (global !== undefined) layout.session = global ? null : opened.sessionId
    if (locked === true) layout.locked = true
    if (locked === false) delete layout.locked
    close(opened, true)
    return summary(layout)
  }

  /**
   * Puts the layouts the current session can see in two lists, in order:
   * `global` ones are offered in every session, `session` ones only in this
   * one. Every visible layout is named exactly once. Layouts of other
   * sessions keep their places.
   */
  function arrange({ global, session }) {
    const opened = open()
    const all = layoutsOf(opened.data)
    const visible = all.filter(visibleIn(opened.sessionId))
    const named = [...global, ...session]
    const ids = new Set(visible.map((l) => l.id))
    if (
      named.length !== visible.length ||
      new Set(named).size !== named.length ||
      !named.every((id) => ids.has(id))
    ) {
      throw new LayoutError(
        'Name every layout this session can see exactly once',
        400,
      )
    }
    const byId = new Map(visible.map((l) => [l.id, l]))
    for (const id of global) byId.get(id).session = null
    for (const id of session) byId.get(id).session = opened.sessionId
    // The visible layouts take the slots they held, in the new order.
    const ordered = named.map((id) => byId.get(id))
    let next = 0
    opened.data.layouts = all.map((l) => (ids.has(l.id) ? ordered[next++] : l))
    close(opened, true)
    return list()
  }

  /**
   * Deletes a layout. The last one the session can see cannot go; when it
   * was open, the next one (else the one before) opens.
   */
  function remove(id) {
    const opened = open()
    const layout = findVisible(opened, id)
    const visible = layoutsOf(opened.data).filter(visibleIn(opened.sessionId))
    if (visible.length <= 1) {
      throw new LayoutError('A session keeps at least one layout', 400)
    }
    if (opened.current.id === id) {
      const at = visible.indexOf(layout)
      makeCurrent(opened, visible[at + 1] ?? visible[at - 1])
    }
    opened.data.layouts = layoutsOf(opened.data).filter((l) => l.id !== id)
    close(opened, true)
    return list()
  }

  /** Opens another layout. @returns {object} Its contents */
  function switchTo(id) {
    const opened = open()
    const layout = findVisible(opened, id)
    makeCurrent(opened, layout)
    close(opened, true)
    return layout.layout ?? emptyLayout()
  }

  /** A session was deleted: its own layouts go with it. */
  function sessionRemoved(sessionId) {
    const file = dataFile.read({ forWrite: true })
    const before = layoutsOf(file.data)
    const after = before.filter((l) => l.session !== sessionId)
    if (after.length === before.length) return
    file.data.layouts = after
    dataFile.write(file)
  }

  return {
    current,
    saveCurrent,
    list,
    create,
    update,
    arrange,
    remove,
    switchTo,
    sessionRemoved,
  }
}
