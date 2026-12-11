// custom-ui Markdown renderer overrides for campaign documents.
import { html } from 'htm/preact'
import { css } from '../../custom-ui/goober-setup.mjs'
import { defaultRenderers } from '../../custom-ui/layout/markdown/renderers.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { H1, H2, H3 } from '../../custom-ui/themed-base.mjs'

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

/**
 * Renderer overrides: document-scale headings and inline campaign images.
 *
 * @param {{ onImage?: (src: string, alt: string) => void }} [options]
 * @returns {object} A `renderers` prop for custom-ui `Markdown`
 */
export function documentRenderers({ onImage } = {}) {
  return {
    heading: (token) => {
      const Tag = HEADINGS[token.depth]
      if (!Tag) return defaultRenderers.heading(token)
      return html`<${Tag} key=${token.key} style=${{ margin: '0.4em 0 0.2em' }}
        >${token.children ?? token.text}<//
      >`
    },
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
