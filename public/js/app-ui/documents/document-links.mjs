// Links between campaign documents: resolving a markdown link to a document
// path, and writing a link from one document to another.

function decode(segment) {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

/** The folder part of a document path, without a trailing slash. */
function folderOf(path) {
  const index = path.lastIndexOf('/')
  return index === -1 ? '' : path.slice(0, index)
}

/**
 * The document a markdown link points to. A link to a `.md` file is relative
 * to the linking document, or to `docs/` when it starts with `/`. A `#heading`
 * or `?query` and URL encoding are ignored. Anything else (another host, a
 * scheme, an image, a link that climbs out of `docs/`) is not a document link.
 *
 * @param {string} href - The link as written
 * @param {string} fromPath - Path of the linking document under `docs/`
 * @returns {string|null} Document path under `docs/`, or null
 */
export function resolveDocumentLink(href, fromPath = '') {
  if (typeof href !== 'string') return null
  const trimmed = href.trim()
  if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('#')) {
    return null
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return null
  const bare = trimmed.split(/[?#]/)[0]
  const parts = bare.split('/').map(decode)
  if (!parts[parts.length - 1].toLowerCase().endsWith('.md')) return null
  const stack = bare.startsWith('/')
    ? []
    : folderOf(fromPath).split('/').filter(Boolean)
  for (const part of parts) {
    if (part === '' || part === '.') continue
    if (part === '..') {
      if (stack.length === 0) return null
      stack.pop()
    } else stack.push(part)
  }
  return stack.length ? stack.join('/') : null
}

/**
 * A relative link from one document to another, URL-encoded segment by
 * segment, for writing into markdown.
 *
 * @param {string} fromPath - The document the link is written in
 * @param {string} toPath - The linked document
 * @returns {string}
 */
export function relativeDocumentLink(fromPath, toPath) {
  const from = folderOf(fromPath).split('/').filter(Boolean)
  const to = toPath.split('/')
  let shared = 0
  while (
    shared < from.length &&
    shared < to.length - 1 &&
    from[shared] === to[shared]
  ) {
    shared += 1
  }
  const up = from.slice(shared).map(() => '..')
  return [...up, ...to.slice(shared)].map(encodeURIComponent).join('/')
}
