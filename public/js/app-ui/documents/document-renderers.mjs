// custom-ui Markdown renderer overrides for campaign documents.
import { html } from 'htm/preact'
import { TooltipTarget } from '../tooltip-target.mjs'
import { css } from '../../custom-ui/goober-setup.mjs'
import { defaultRenderers } from '../../custom-ui/layout/markdown/renderers.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { H1, H2, H3 } from '../../custom-ui/themed-base.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import {
  schemeCard,
  schemeRenderer,
  schemeTarget,
} from '../workspace/link-schemes.mjs'
import { WorkspaceLink } from '../workspace/workspace-link.mjs'
import { useLinkPreview } from '../cards/link-preview.mjs'
import { useDocumentPreview } from './document-preview.mjs'
import { ImageActionsImg } from '../images/image-actions.mjs'
import { targetId } from '../workspace/workspace-state.mjs'
import { resolveDocumentLink } from './document-links.mjs'
import {
  headingSlug,
  headingText,
  linkHeading,
  requestHeading,
} from './heading-links.mjs'

const HEADINGS = { 1: H1, 2: H2, 3: H3 }

/**
 * The document a link names, from `resolveDocumentLink`. A link that names
 * no document but starts with `docs/` (`./docs/setup.md`, as written for a
 * repository) is read again from the campaign's `docs/` folder, where every
 * document lives.
 */
function linkedDocument(href, fromPath, findDocument) {
  const path = resolveDocumentLink(href, fromPath)
  if (!path || findDocument(path)) return path
  const rest = href.trim().replace(/^(\.\/)+/, '')
  if (!/^docs\//i.test(rest)) return path
  const fromRoot = resolveDocumentLink(`/${rest.slice('docs/'.length)}`)
  return fromRoot && findDocument(fromRoot) ? fromRoot : path
}

/**
 * A link to a heading in the same document (`#setup--installation`): a click
 * scrolls the document to it.
 */
function HeadingLink({ path, slug, children }) {
  return html`<a
    href=${`#${encodeURIComponent(slug)}`}
    data-heading-link=${slug}
    onClick=${(event) => {
      event.preventDefault()
      requestHeading(path, slug)
    }}
    >${children}</a
  >`
}

function safeSegment(segment) {
  try {
    return encodeURIComponent(decodeURIComponent(segment))
  } catch {
    return encodeURIComponent(segment)
  }
}

/** File extensions that make a link an image link. */
export const IMAGE_LINK_EXTENSIONS = [
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.svg',
  '.avif',
]

function decodeSegment(segment) {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

/**
 * The path under the campaign `images/` folder that a relative image
 * reference names, decoded. Images resolve by path from `images/`, not from
 * the document, the same rule as the old app, so `./`, `/` and `../images/`
 * prefixes are dropped. Returns null for an external image (another host or
 * a scheme) or an empty reference.
 *
 * @param {string} href - The image path as written in the document
 * @returns {string|null}
 */
export function campaignImagePath(href) {
  if (typeof href !== 'string') return null
  const trimmed = href.trim()
  if (!trimmed) return null
  if (trimmed.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    return null
  }
  const relative = trimmed
    .split(/[?#]/)[0]
    .replace(/^\/campaign-media\//, '')
    .replace(/^\/+/, '')
    .replace(/^(\.\/)+/, '')
    .replace(/^(\.\.\/)*images\//, '')
  if (!relative) return null
  return relative.split('/').map(decodeSegment).join('/')
}

/**
 * Whether a markdown link (not an inline image) points at a campaign image:
 * a relative link ending in an image file extension.
 *
 * @param {string} href
 * @returns {string|null} The image path under `images/`, or null
 */
export function imageLinkPath(href) {
  const imagePath = campaignImagePath(href)
  if (!imagePath) return null
  const lower = imagePath.toLowerCase()
  return IMAGE_LINK_EXTENSIONS.some((ext) => lower.endsWith(ext))
    ? imagePath
    : null
}

/** File extensions that make a link a music link. */
export const AUDIO_LINK_EXTENSIONS = [
  '.mp3',
  '.ogg',
  '.oga',
  '.wav',
  '.m4a',
  '.flac',
  '.webm',
  '.opus',
]

/**
 * The path under the campaign `audio/` folder that a link to an audio file
 * names, decoded, or null. Like images, audio resolves by path from its own
 * folder, not from the document: a bare name, `audio/…`, `../audio/…` and
 * `/campaign-audio/…` all name the same file. External links and links to
 * other files are not audio links.
 *
 * @param {string} href - The link target as written in the document
 * @returns {string|null}
 */
export function campaignAudioPath(href) {
  if (typeof href !== 'string') return null
  const trimmed = href.trim()
  if (!trimmed) return null
  if (trimmed.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    return null
  }
  const relative = trimmed
    .split(/[?#]/)[0]
    .replace(/^\/campaign-audio\//, '')
    .replace(/^\/+/, '')
    .replace(/^(\.\/)+/, '')
    .replace(/^(\.\.\/)*audio\//, '')
  if (!relative) return null
  const lower = relative.toLowerCase()
  if (!AUDIO_LINK_EXTENSIONS.some((ext) => lower.endsWith(ext))) return null
  return relative.split('/').map(decodeSegment).join('/')
}

/**
 * Where a document image lives. A relative path is a campaign image and
 * resolves to `/campaign-media/<path>` (the campaign `images/` folder), the
 * same rule as the old app. Returns null for an external image.
 *
 * @param {string} href - The image path as written in the document
 * @returns {string|null}
 */
export function campaignImageSrc(href) {
  const imagePath = campaignImagePath(href)
  if (!imagePath) return null
  return `/campaign-media/${imagePath.split('/').map(safeSegment).join('/')}`
}

function imageClass(theme) {
  return css`
    display: block;
    max-width: 100%;
    max-height: 480px;
    margin: ${theme.spacing.medium.gap} 0;
    border-radius: ${theme.border.radius.medium};
    cursor: zoom-in;
  `
}

// Fenced blocks in campaign documents hold read-aloud and description prose,
// not code: a plain boxed block with no header or copy button, whose long
// lines wrap like the rest of the document instead of scrolling sideways.
function codeBlockClass(theme) {
  return css`
    margin: ${theme.spacing.medium.gap} 0 0 0;
    padding: ${theme.spacing.medium.padding};
    background-color: ${theme.colors.background.tertiary};
    border: ${theme.border.width} ${theme.border.style}
      ${theme.colors.border.secondary};
    border-radius: ${theme.border.radius.small};
    &:first-child {
      margin-top: 0;
    }
    & code {
      font-family: ${theme.monotype.fontFamily};
      font-size: ${theme.monotype.fontSize.medium};
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
  `
}

function missingClass(theme) {
  return css`
    color: ${theme.colors.text.secondary};
    text-decoration: line-through;
    cursor: help;
  `
}

/** Text that may sit between the links of a row of link cards. */
const CARD_ROW_SEPARATOR = /^[\s,;]*$/

/**
 * The links of a paragraph made only of links whose schemes draw cards
 * (`card:`, `rules:`), with spaces, commas or semicolons between them, each
 * as `{ link, index }` (`index` into the paragraph's tokens), or null.
 */
export function cardLinks(tokens) {
  const found = []
  for (const [index, part] of (tokens ?? []).entries()) {
    if (part.type === 'text' && CARD_ROW_SEPARATOR.test(part.text ?? '')) {
      continue
    }
    if (part.type !== 'link') return null
    if (!schemeCard(part.href) || !schemeTarget(part.href)) return null
    found.push({ link: part, index })
  }
  return found.length ? found : null
}

/** A row of link cards: side by side, wrapping. */
function cardRowClass(theme) {
  return css`
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    column-gap: ${theme.spacing.small.gap};
  `
}

/**
 * A link a registered scheme names (`card:Dagon`). A homebrew's link previews
 * its condensed card on hover; a paragraph of nothing but such links is drawn
 * as their cards instead (the `paragraph` arm) and never comes here.
 */
function SchemeLink({ target, name, links, children }) {
  const preview = useLinkPreview(target.kind === 'card' ? target : null, links)
  return html`<${WorkspaceLink}
    target=${target}
    title=${name}
    links=${links}
    data-scheme-link=${`${target.kind}:${target.path}`}
    ...${preview}
    >${children}<//
  >`
}

/**
 * A link to a campaign document: a workspace link that previews the
 * document on hover (`useDocumentPreview`).
 */
function DocumentLink({ doc, path, fromPath, heading, links, children }) {
  const preview = useDocumentPreview(doc, (links ?? linkActions).state)
  return html`<${WorkspaceLink}
    target=${{ kind: 'document', path }}
    placement="beside"
    after=${fromPath ? targetId({ kind: 'document', path: fromPath }) : undefined}
    title=${doc.label}
    links=${links}
    afterView=${heading ? () => requestHeading(path, heading) : undefined}
    data-document-heading=${heading ?? undefined}
    ...${preview}
    >${children}<//
  >`
}

/**
 * Renderer overrides: document-scale headings, inline campaign images,
 * links to other documents and fenced blocks whose lines wrap.
 *
 * A link to a document becomes a workspace link that opens beside; a link to
 * a document that does not exist is struck through. A link to a campaign
 * image, and an inline campaign image, are image links: a click views the
 * image (the full-sized preview) and a right-click lists its actions; an
 * inline image drags like an Images panel thumbnail. A link
 * to a campaign audio file is a music link: a click plays it. A document
 * link opens its document in a full-height column right after the one it is
 * in. A link whose
 * scheme a feature registered (`card:Dagon`) is a workspace link to the
 * target the scheme names.
 *
 * @param {object} [options]
 * @param {(src: string, alt: string) => void} [options.onImage] - Replaces
 *   what clicking an inline image does
 * @param {string} [options.fromPath] - Path of the rendered document
 * @param {(path: string) => { label: string }|undefined} [options.findDocument]
 *   - Looks a document up by path; without it document links are left as is
 * @param {object} [options.links] - Link model for document links
 * @param {boolean} [options.linkCards] - A link alone in its paragraph whose
 *   scheme has a card (`card:`, `rules:`) is drawn as that card, and several
 *   such links on one line as a row of cards: documents' view mode
 * @returns {object} A `renderers` prop for custom-ui `Markdown`
 */
export function documentRenderers({
  onImage,
  fromPath = '',
  findDocument,
  links,
  linkCards = false,
} = {}) {
  const model = links ?? linkActions
  return {
    ...(linkCards && {
      paragraph: (token) => {
        const fallback = defaultRenderers.paragraph(token)
        const found = cardLinks(token.tokens)
        if (!found) return fallback
        const draw = ({ link, index }, key, alone) =>
          schemeCard(link.href)({
            token: { ...link, key },
            target: schemeTarget(link.href),
            links: model,
            fallback: alone,
          })
        if (found.length === 1) return draw(found[0], token.key, fallback)
        // Several on one line sit side by side; one that cannot load shows
        // as its link alone.
        return html`<div
          key=${token.key}
          class=${cardRowClass(currentTheme.value)}
          data-link-card-row
        >
          ${found.map((one) =>
            draw(
              one,
              `${token.key}-${one.index}`,
              html`<span>${token.children?.[one.index]}</span>`,
            ),
          )}
        </div>`
      },
    }),
    link: (token) => {
      const imagePath = imageLinkPath(token.href)
      if (imagePath) {
        const content = token.children ?? token.text
        return html`<${WorkspaceLink}
          key=${token.key}
          target=${{ kind: 'image', path: imagePath }}
          title=${token.text || imagePath}
          links=${model}
          data-image-link=${imagePath}
          >${content}<//
        >`
      }
      // A registered scheme (`card:Dagon`) names its target directly.
      const schemed = schemeTarget(token.href)
      if (schemed) {
        const render = schemeRenderer(token.href)
        if (render) return render({ token, target: schemed, links: model })
        const content = token.children ?? token.text
        return html`<${SchemeLink}
          key=${token.key}
          target=${schemed}
          name=${token.text || schemed.path}
          links=${model}
          >${content}<//
        >`
      }
      const audioPath = campaignAudioPath(token.href)
      if (audioPath) {
        const content = token.children ?? token.text
        return html`<${WorkspaceLink}
          key=${token.key}
          target=${{ kind: 'music', path: audioPath }}
          title=${token.text || audioPath}
          links=${model}
          data-music-link=${audioPath}
          >${content}<//
        >`
      }
      const ownHeading =
        fromPath && typeof token.href === 'string'
          ? token.href.trim().startsWith('#') && linkHeading(token.href)
          : null
      if (ownHeading) {
        return html`<${HeadingLink}
          key=${token.key}
          path=${fromPath}
          slug=${ownHeading}
          >${token.children ?? token.text}<//
        >`
      }
      const path =
        findDocument && linkedDocument(token.href, fromPath, findDocument)
      if (!path) return defaultRenderers.link(token)
      const heading = linkHeading(token.href)
      const content = token.children ?? token.text
      const doc = findDocument(path)
      if (!doc) {
        return html`<${TooltipTarget}
          key=${token.key}
          class=${missingClass(currentTheme.value)}
          tooltip=${`No document at ${path}`}
          data-missing-document=${path}
          >${content}<//
        >`
      }
      return html`<${DocumentLink}
        key=${token.key}
        doc=${doc}
        path=${path}
        fromPath=${fromPath}
        heading=${heading}
        links=${links}
        >${content}<//
      >`
    },
    heading: (token) => {
      const Tag = HEADINGS[token.depth]
      // Each heading carries its slug, so a link can scroll to it.
      const slug = headingSlug(headingText(token))
      if (!Tag) {
        // Deeper headings keep custom-ui's look; a plain block carries the
        // slug (its margins collapse through it).
        return html`<div key=${token.key} data-heading-slug=${slug}>
          ${defaultRenderers.heading(token)}
        </div>`
      }
      return html`<${Tag}
        key=${token.key}
        style=${{ margin: '0.4em 0 0.2em' }}
        data-heading-slug=${slug}
        >${token.children ?? token.text}<//
      >`
    },
    code: (token) =>
      html`<pre
        key=${token.key}
        class=${codeBlockClass(currentTheme.value)}
        data-wrapped-code
      ><code>${token.text ?? ''}</code></pre>`,
    image: (token) => {
      const src = campaignImageSrc(token.href)
      if (!src) return defaultRenderers.image(token)
      const alt = token.text ?? ''
      const path = campaignImagePath(token.href)
      return html`<${ImageActionsImg}
        key=${token.key}
        class=${imageClass(currentTheme.value)}
        path=${path}
        src=${src}
        alt=${alt}
        label=${alt}
        tooltip=${token.title ?? alt}
        links=${model}
        onView=${onImage ? () => onImage(src, alt) : undefined}
      />`
    },
  }
}
