/**
 * Binds the plain damage text in a spell's prose to its structured roll, so
 * the text follows the rank picker: Fireball's "dealing 6d6 fire damage"
 * becomes "dealing [6d6 fire](roll:d0) damage".
 *
 * Only the text before the first **Heightened** paragraph is searched, so the
 * heightening lines ("increases by 2d6") stay as written. A roll whose text
 * isn't found is counted for the import report.
 */

function escape(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * @param {string} body - Markdown
 * @param {object} rolls - The entry's rolls
 * @param {string[]} keys - The keys to bind (the structured damage rolls)
 * @param {{ count: Function, unbound?: string[] }} ctx
 * @param {string} [name] - The entry's name, for the report
 * @returns {string}
 */
export function bindProse(body, rolls, keys, ctx, name = '') {
  if (!keys.length) return body
  const cut = body.search(/\*\*Heightened/)
  let head = cut === -1 ? body : body.slice(0, cut)
  const tail = cut === -1 ? '' : body.slice(cut)
  for (const key of keys) {
    const part = rolls[key]?.parts?.[0]
    if (!part) continue
    const formula = escape(part.formula).replace(/\\\+/g, '\\s*\\+\\s*')
    const category = part.category ? `(?:\\s+${escape(part.category)})?` : ''
    const types = (part.types ?? []).length
      ? `(?:\\s+${part.types.map(escape).join('(?:\\s+|\\s+and\\s+)')})?`
      : ''
    // Not inside an existing link: no `[` before it on the same token and no
    // `](` right after it.
    const pattern = new RegExp(
      `(?<![\\w\\[+])(${formula}${category}${types})(?![\\w\\]])`,
    )
    const match = head.match(pattern)
    if (match && !insideLink(head, match.index)) {
      const text = match[1]
      head = `${head.slice(0, match.index)}[${text}](roll:${key})${head.slice(match.index + text.length)}`
      ctx.count('damage text bound to its roll')
    } else {
      ctx.count('damage text not found in the prose')
      ctx.unbound?.push(name || key)
    }
  }
  return head + tail
}

/** Whether position `at` is inside the text of a markdown link. */
function insideLink(text, at) {
  const open = text.lastIndexOf('[', at)
  const close = text.lastIndexOf(']', at)
  return open > close && /^[^\]]*\]\(/.test(text.slice(at))
}
