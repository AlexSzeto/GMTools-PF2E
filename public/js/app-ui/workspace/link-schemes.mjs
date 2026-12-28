// Link schemes: document links like `card:Dagon` that name a workspace target
// by scheme instead of by path. A feature registers its scheme, and the
// document renderer turns matching links into workspace links.

const schemes = new Map()
const renderers = new Map()
const cards = new Map()

/**
 * Makes `scheme:` links point at targets.
 *
 * @param {string} scheme - Lower-case scheme without the colon (`card`)
 * @param {(value: string) => { kind: string, path: string }|null} toTarget -
 *   Turns the decoded text after the colon into a target, or null when it
 *   names nothing
 * @param {{ render?: (props: { token: object, target: object,
 *   links: object }) => any, card?: (props: { token: object,
 *   target: object, links: object, fallback: any }) => any }} [options] -
 *   `render` draws the link in documents in place of the plain workspace
 *   link (rules links strike out entries the library does not have); `card`
 *   draws a link that stands alone in its paragraph, in place of the
 *   paragraph (`fallback` is the paragraph as it would be drawn)
 */
export function registerLinkScheme(scheme, toTarget, { render, card } = {}) {
  const key = scheme.toLowerCase()
  schemes.set(key, toTarget)
  if (render) renderers.set(key, render)
  else renderers.delete(key)
  if (card) cards.set(key, card)
  else cards.delete(key)
}

/** Forgets a scheme (tests). */
export function unregisterLinkScheme(scheme) {
  schemes.delete(scheme.toLowerCase())
  renderers.delete(scheme.toLowerCase())
  cards.delete(scheme.toLowerCase())
}

/** The renderer a scheme registered for a link, or null. */
export function schemeRenderer(href) {
  if (typeof href !== 'string') return null
  const match = href.trim().match(/^([a-z][a-z0-9+.-]*):/i)
  return (match && renderers.get(match[1].toLowerCase())) ?? null
}

/** The card renderer a scheme registered for a link alone on its line, or null. */
export function schemeCard(href) {
  if (typeof href !== 'string') return null
  const match = href.trim().match(/^([a-z][a-z0-9+.-]*):/i)
  return (match && cards.get(match[1].toLowerCase())) ?? null
}

function decode(value) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/**
 * The target a link names through a registered scheme, or null.
 *
 * @param {string} href - The link target as written (`card:Abyssal%20Hound`)
 * @returns {{ kind: string, path: string }|null}
 */
export function schemeTarget(href) {
  if (typeof href !== 'string') return null
  const match = href.trim().match(/^([a-z][a-z0-9+.-]*):(.*)$/i)
  if (!match) return null
  const toTarget = schemes.get(match[1].toLowerCase())
  if (!toTarget) return null
  const value = decode(match[2]).trim()
  if (!value) return null
  return toTarget(value) ?? null
}
