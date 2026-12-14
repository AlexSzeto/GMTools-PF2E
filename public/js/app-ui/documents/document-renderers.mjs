// custom-ui Markdown renderer overrides for campaign documents.
import { html } from 'htm/preact'
import { css } from '../../custom-ui/goober-setup.mjs'
import { defaultRenderers } from '../../custom-ui/layout/markdown/renderers.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { H1, H2, H3 } from '../../custom-ui/themed-base.mjs'
import { WorkspaceLink } from '../workspace/workspace-link.mjs'
import { resolveDocumentLink } from './document-links.mjs'

const HEADINGS = { 1: H1, 2: H2, 3: H3 }

function safeSegment(segment) {
  try {
    return encodeURIComponent(decodeURIComponent(segment))
  } catch {
    return encodeURIComponent(segment)
  }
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
  if (typeof href !== 'string') return null
  const trimmed = href.trim()
  if (!trimmed) return null
  if (trimmed.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    return null
  }
  if (trimmed.startsWith('/campaign-media/')) return trimmed
  const relative = trimmed
    .replace(/^\/+/, '')
    .replace(/^(\.\/)+/, '')
    .replace(/^(\.\.\/)*images\//, '')
  return `/campaign-media/${relative.split('/').map(safeSegment).join('/')}`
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
// not code: keep custom-ui's block styling but wrap long lines like the rest
// of the document instead of scrolling sideways.
const wrappedCodeClass = css`
  & pre {
    overflow-x: visible;
  }
  & pre code {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
`

function missingClass(theme) {
  return css`
    color: ${theme.colors.text.secondary};
    text-decoration: line-through;
    cursor: help;
  `
}

/**
 * Renderer overrides: document-scale headings, inline campaign images,
 * links to other documents and fenced blocks whose lines wrap.
 *
 * A link to a document becomes a workspace link that opens beside; a link to
 * a document that does not exist is struck through.
 *
 * @param {object} [options]
 * @param {(src: string, alt: string) => void} [options.onImage]
 * @param {string} [options.fromPath] - Path of the rendered document
 * @param {(path: string) => { label: string }|undefined} [options.findDocument]
 *   - Looks a document up by path; without it document links are left as is
 * @param {object} [options.links] - Link model for document links
 * @returns {object} A `renderers` prop for custom-ui `Markdown`
 */
export function documentRenderers({
  onImage,
  fromPath = '',
  findDocument,
  links,
} = {}) {
  return {
    link: (token) => {
      const path = findDocument && resolveDocumentLink(token.href, fromPath)
      if (!path) return defaultRenderers.link(token)
      const content = token.children ?? token.text
      const doc = findDocument(path)
      if (!doc) {
        return html`<span
          key=${token.key}
          class=${missingClass(currentTheme.value)}
          title=${`No document at ${path}`}
          data-missing-document=${path}
          >${content}</span
        >`
      }
      return html`<${WorkspaceLink}
        key=${token.key}
        target=${{ kind: 'document', path }}
        placement="beside"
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
      html`<div key=${token.key} class=${wrappedCodeClass} data-wrapped-code>
        ${defaultRenderers.code({ ...token, key: undefined })}
      </div>`,
    image: (token) => {
      const src = campaignImageSrc(token.href)
      if (!src) return defaultRenderers.image(token)
      const alt = token.text ?? ''
      return html`<img
        key=${token.key}
        class=${imageClass(currentTheme.value)}
        src=${src}
        alt=${alt}
        title=${token.title ?? alt}
        onClick=${() => onImage?.(src, alt)}
      />`
    },
  }
}
