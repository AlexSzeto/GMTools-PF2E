// Link schemes: document links like `card:Dagon` that name a workspace target
// by scheme instead of by path. A feature registers its scheme, and the
// document renderer turns matching links into workspace links.

const schemes = new Map()

/**
 * Makes `scheme:` links point at targets.
 *
 * @param {string} scheme - Lower-case scheme without the colon (`card`)
 * @param {(value: string) => { kind: string, path: string }|null} toTarget -
 *   Turns the decoded text after the colon into a target, or null when it
 *   names nothing
 */
export function registerLinkScheme(scheme, toTarget) {
  schemes.set(scheme.toLowerCase(), toTarget)
}

/** Forgets a scheme (tests). */
export function unregisterLinkScheme(scheme) {
  schemes.delete(scheme.toLowerCase())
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
