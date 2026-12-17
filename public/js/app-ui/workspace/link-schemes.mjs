// Link schemes: document links like `card:Dagon` that name a workspace target
// by scheme instead of by path. A feature registers its scheme, and the
// document renderer turns matching links into workspace links.

const schemes = new Map()
const renderers = new Map()
const embeds = new Map()

/**
 * Makes `scheme:` links point at targets.
 *
 * @param {string} scheme - Lower-case scheme without the colon (`card`)
 * @param {(value: string) => { kind: string, path: string }|null} toTarget -
 *   Turns the decoded text after the colon into a target, or null when it
 *   names nothing
 * @param {{ render?: (props: { token: object, target: object,
 *   links: object }) => any }} [options] - `render` draws the link in
 *   documents in place of the plain workspace link (rules links strike out
 *   entries the library does not have); `embed` draws the link written as
 *   an inline image (`![Dagon](card:Dagon)`) in its place, such as a full
 *   card
 */
export function registerLinkScheme(scheme, toTarget, { render, embed } = {}) {
  schemes.set(scheme.toLowerCase(), toTarget)
  if (render) renderers.set(scheme.toLowerCase(), render)
  else renderers.delete(scheme.toLowerCase())
  if (embed) embeds.set(scheme.toLowerCase(), embed)
  else embeds.delete(scheme.toLowerCase())
}

/** Forgets a scheme (tests). */
export function unregisterLinkScheme(scheme) {
  schemes.delete(scheme.toLowerCase())
  renderers.delete(scheme.toLowerCase())
  embeds.delete(scheme.toLowerCase())
}

/** The renderer a scheme registered for a link, or null. */
export function schemeRenderer(href) {
  if (typeof href !== 'string') return null
  const match = href.trim().match(/^([a-z][a-z0-9+.-]*):/i)
  return (match && renderers.get(match[1].toLowerCase())) ?? null
}

/** The embed a scheme registered for an inline-image link, or null. */
export function schemeEmbed(href) {
  if (typeof href !== 'string') return null
  const match = href.trim().match(/^([a-z][a-z0-9+.-]*):/i)
  return (match && embeds.get(match[1].toLowerCase())) ?? null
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
