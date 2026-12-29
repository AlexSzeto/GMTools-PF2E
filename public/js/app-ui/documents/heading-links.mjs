// Links to a heading: `[text](#setup--installation)` in the same document,
// or `[text](other.md#setup--installation)` in another. Headings are named
// by GitHub-style slugs, and a click asks the document's column to scroll to
// the heading (`requestHeading`), which `useHeadingScroll` carries out once
// the document is showing.
import { useEffect } from 'preact/hooks'
import { createStore, useStore } from '../workspace/store.mjs'

/**
 * A heading's slug, as GitHub makes it: lower case, punctuation dropped,
 * each space a hyphen ("Setup & Installation" → "setup--installation").
 * Letters and digits of any script, `-` and `_` are kept.
 *
 * @param {string} text - The heading's plain text
 * @returns {string}
 */
export function headingSlug(text) {
  return String(text ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-')
}

/**
 * The plain text of a heading token: the text of its inline parts, without
 * markdown (a link's text, not its address).
 *
 * @param {{ text?: string, tokens?: object[] }} token
 * @returns {string}
 */
export function headingText(token) {
  if (Array.isArray(token?.tokens) && token.tokens.length) {
    return token.tokens.map(headingText).join('')
  }
  return token?.text ?? ''
}

function decode(value) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/**
 * The heading a link names after its `#`, as a slug, or null when it names
 * none.
 *
 * @param {string} href
 * @returns {string|null}
 */
export function linkHeading(href) {
  if (typeof href !== 'string') return null
  const index = href.indexOf('#')
  if (index === -1) return null
  const slug = decode(href.slice(index + 1))
    .trim()
    .toLowerCase()
  return slug || null
}

/**
 * The slugs of the headings in a document body, in order, numbered the way
 * GitHub numbers repeats: the second "Notes" is `notes-1`.
 *
 * @param {Element} root
 * @returns {{ slug: string, element: Element }[]}
 */
export function headingSlugs(root) {
  const seen = new Map()
  return [...root.querySelectorAll('[data-heading-slug]')].map((element) => {
    const base = element.getAttribute('data-heading-slug')
    const count = seen.get(base) ?? 0
    seen.set(base, count + 1)
    return { slug: count ? `${base}-${count}` : base, element }
  })
}

/**
 * What a document was asked to show: a heading a link names,
 * `{ path, slug }`, or the block holding a search match, `{ path, offset }`
 * (an offset into the document's text). Null when nothing is asked.
 */
export const headingRequest = createStore(null)

/**
 * Asks the document at `path` to scroll to a heading, now if it is showing,
 * or once its column has loaded it.
 *
 * @param {string} path - Document path under `docs/`
 * @param {string} slug
 */
export function requestHeading(path, slug) {
  headingRequest.value = { path, slug }
}

/**
 * Asks the document at `path` to scroll to the block holding `offset` (a
 * search match) and mark it for a moment, now or once it has loaded.
 *
 * @param {string} path
 * @param {number} offset - Into the document's whole text
 */
export function requestMatch(path, offset) {
  headingRequest.value = { path, offset }
}

/** How long a paragraph reached by a link or a search stays marked. */
export const MATCH_MARK_MS = 2000

/** Marks a paragraph with `data-scroll-mark` for `MATCH_MARK_MS`. */
function markFor(block) {
  if (!block) return
  block.setAttribute('data-scroll-mark', '')
  setTimeout(() => block.removeAttribute('data-scroll-mark'), MATCH_MARK_MS)
}

/**
 * Scrolls the document at `path` to the heading a link asked for, once the
 * document's text is showing in `bodyRef`. A heading the document does not
 * have is reported through `onMissing`, and the document stays where it is.
 * A search match scrolls to the block `findBlock(offset)` gives. Either
 * way the paragraph reached is marked with `data-scroll-mark` for a moment.
 *
 * @param {string} path
 * @param {{ current: Element|null }} bodyRef
 * @param {string} text - The document's text: the headings change with it
 * @param {(slug: string) => void} [onMissing]
 * @param {(offset: number) => Element|null} [findBlock]
 */
export function useHeadingScroll(path, bodyRef, text, onMissing, findBlock) {
  const request = useStore(headingRequest)
  useEffect(() => {
    if (!request || !path || request.path !== path || !bodyRef.current) return
    headingRequest.value = null
    if (request.offset !== undefined) {
      const block = findBlock?.(request.offset)
      if (!block) return
      block.scrollIntoView?.({ block: 'center', inline: 'nearest' })
      markFor(block)
      return
    }
    const found = headingSlugs(bodyRef.current).find(
      (heading) => heading.slug === request.slug,
    )
    if (!found) {
      onMissing?.(request.slug)
      return
    }
    found.element.scrollIntoView?.({ block: 'start', inline: 'nearest' })
    // The heading's paragraph is marked as a search result's is.
    markFor(found.element.closest('[data-snippet]'))
  }, [request, path, text])
}
