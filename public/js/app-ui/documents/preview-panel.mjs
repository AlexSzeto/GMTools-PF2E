// The Preview panel: a short card for one document, opened from a link.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Markdown } from '../../custom-ui/layout/markdown/markdown.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { parseFrontMatter } from '../../shared/front-matter.mjs'
import { fetchDocumentText } from '../workspace/campaign-api.mjs'
import { typeInfo } from '../workspace/document-types.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { campaignImageSrc } from './document-renderers.mjs'
import { splitSnippets } from './snippets.mjs'
import { ErrorPanel } from '../error-panel.mjs'

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1)

function formatField(value) {
  if (Array.isArray(value)) return value.join(', ')
  return String(value)
}

/**
 * What a preview shows of a document.
 *
 * @param {string} text - The document's markdown
 * @returns {{ type: string|null, fields: [string, string][], image: { src: string, alt: string }|null, paragraph: string|null }}
 *   `fields` are the type's key fields present in the front matter, as
 *   `[label, value]`; `image` is the first campaign image; `paragraph` the
 *   first snippet that is neither a heading nor only an image
 */
export function previewOf(text) {
  const { data, body } = parseFrontMatter(text)
  const type =
    typeof data.type === 'string' && data.type.trim()
      ? data.type.trim().toLowerCase()
      : null
  const fields = (type ? typeInfo(type).fields : [])
    .filter((key) => data[key] !== undefined && data[key] !== '')
    .map((key) => [capitalize(key), formatField(data[key])])
  let image = null
  for (const match of body.matchAll(
    /!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?[^)]*\)/g,
  )) {
    const src = campaignImageSrc(match[2])
    if (src) {
      image = { src, alt: match[1] }
      break
    }
  }
  const paragraph =
    splitSnippets(body)
      .map((snippet) => snippet.text.trim())
      .find(
        (snippet) =>
          !snippet.startsWith('#') &&
          !/^!\[[^\]]*\]\([^)]*\)$/.test(snippet) &&
          !snippet.startsWith('```') &&
          !snippet.startsWith('~~~'),
      ) ?? null
  return { type, fields, image, paragraph }
}

function cardClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    max-width: 420px;
    img {
      max-width: 100%;
      max-height: 240px;
      object-fit: cover;
      border-radius: ${theme.border.radius.medium};
    }
    dl {
      display: grid;
      grid-template-columns: max-content minmax(0, 1fr);
      gap: ${theme.spacing.small.gap} ${theme.spacing.large.gap};
    }
    dt {
      color: ${theme.colors.text.secondary};
    }
  `
}

/**
 * Panel content.
 *
 * @param {{ path: string, state?: object, close?: () => void }} props
 */
export function PreviewPanel({ path, state = workspace, close }) {
  const [result, setResult] = useState({ text: null, error: null })
  useEffect(() => {
    let live = true
    fetchDocumentText(path)
      .then((text) => live && setResult({ text, error: null }))
      .catch((error) => live && setResult({ text: null, error }))
    return () => {
      live = false
    }
  }, [path])
  if (result.error) return html`<${ErrorPanel} error=${result.error} />`
  if (result.text === null) return html`<${Caption}>Loading…<//>`
  const { type, fields, image, paragraph } = previewOf(result.text)
  const label = state.documentTitle(path)
  return html`
    <div class=${cardClass(currentTheme.value)}>
      ${type && html`<${Caption}>${typeInfo(type).label}<//>`}
      ${image && html`<img src=${image.src} alt=${image.alt || label} />`}
      ${
        fields.length > 0 &&
        html`<dl>
          ${fields.map(
            ([term, value]) =>
              html`<dt key=${`t-${term}`}>${term}</dt>
                <dd key=${`d-${term}`}>${value}</dd>`,
          )}
        </dl>`
      }
      ${
        paragraph
          ? html`<${Markdown} content=${paragraph} />`
          : !fields.length &&
            html`<${Caption}>This document has no text yet.<//>`
      }
      <div>
        <${Button}
          size="small"
          icon="link"
          onClick=${() => {
            state.openColumn(
              { kind: 'document', path },
              { placement: 'beside', title: label },
            )
            close?.()
          }}
          >Open beside<//
        >
      </div>
    </div>
  `
}

/**
 * Opens the preview of a document, one panel per document.
 *
 * @param {object} registry - Panel registry
 * @param {object} state - Workspace state
 * @param {string} path
 */
export function openPreview(registry, state, path) {
  return registry.openPanel(
    'preview',
    { path, title: state.documentTitle(path) },
    { key: path },
  )
}
