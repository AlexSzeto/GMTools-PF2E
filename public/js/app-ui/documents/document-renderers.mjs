// custom-ui Markdown renderer overrides for campaign documents.
import { html } from 'htm/preact'
import { TooltipTarget } from '../tooltip-target.mjs'
import { css } from '../../custom-ui/goober-setup.mjs'
import { defaultRenderers } from '../../custom-ui/layout/markdown/renderers.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { H1, H2, H3 } from '../../custom-ui/themed-base.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import {
  schemeCard,
  schemeRenderer,
  schemeTarget,
} from '../workspace/link-schemes.mjs'
import { WorkspaceLink } from '../workspace/workspace-link.mjs'
import { endImageDrag, startImageDrag } from '../images/image-drag.mjs'
import { targetId } from '../workspace/workspace-state.mjs'
import { resolveDocumentLink } from './document-links.mjs'

const HEADINGS = { 1: H1, 2: H2, 3: H3 }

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

/** The one link a paragraph holds and nothing else (spaces aside), or null. */
export function loneLink(tokens) {
  const parts = (tokens ?? []).filter(
    (part) => !(part.type === 'text' && !String(part.text ?? '').trim()),
  )
  return parts.length === 1 && parts[0].type === 'link' ? parts[0] : null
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
 *   scheme has a card (`card:`, `rules:`) is drawn as that card: documents'
 *   view mode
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
        const link = loneLink(token.tokens)
        const card = link && schemeCard(link.href)
        const target = card && schemeTarget(link.href)
        const fallback = defaultRenderers.paragraph(token)
        if (!target) return fallback
        return card({
          token: { ...link, key: token.key },
          target,
          links: model,
          fallback,
        })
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
        return html`<${WorkspaceLink}
          key=${token.key}
          target=${schemed}
          title=${token.text || schemed.path}
          links=${model}
          data-scheme-link=${`${schemed.kind}:${schemed.path}`}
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
      const path = findDocument && resolveDocumentLink(token.href, fromPath)
      if (!path) return defaultRenderers.link(token)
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
      return html`<${WorkspaceLink}
        key=${token.key}
        target=${{ kind: 'document', path }}
        placement="beside"
        after=${fromPath ? targetId({ kind: 'document', path: fromPath }) : undefined}
        title=${doc.label}
        links=${links}
        >${content}<//
      >`
    },
    heading: (token) => {
      const Tag = HEADINGS[token.depth]
      if (!Tag) return defaultRenderers.heading(token)
      return html`<${Tag} key=${token.key} style=${{ margin: '0.4em 0 0.2em' }}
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
      const target = { kind: 'image', path: campaignImagePath(token.href) }
      const onClick = () => {
        if (onImage) onImage(src, alt)
        else model.viewTarget(target, { title: alt || undefined })
      }
      const onContextMenu = (event) => {
        event.preventDefault()
        showContextMenu({
          x: event.clientX,
          y: event.clientY,
          items: model.getLinkActions(target),
        })
      }
      return html`<${TooltipTarget}
        as="img"
        key=${token.key}
        class=${imageClass(currentTheme.value)}
        src=${src}
        alt=${alt}
        tooltip=${token.title ?? alt}
        data-target=${`image:${target.path}`}
        draggable="true"
        ondragstart=${(event) =>
          startImageDrag(event, { path: target.path, label: alt })}
        ondragend=${endImageDrag}
        onClick=${onClick}
        onContextMenu=${onContextMenu}
      />`
    },
  }
}
