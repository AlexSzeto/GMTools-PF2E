// Floating panel that shows one campaign image larger.
import { html } from 'htm/preact'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'

function pictureClass(theme) {
  return css`
    display: block;
    max-width: 100%;
    max-height: 70vh;
    margin: 0 auto ${theme.spacing.medium.gap};
    border-radius: ${theme.border.radius.medium};
  `
}

/** The file name at the end of an image URL. */
export function imageFileName(src) {
  const last =
    String(src ?? '')
      .split('/')
      .pop() ?? ''
  try {
    return decodeURIComponent(last)
  } catch {
    return last
  }
}

/**
 * @param {{ src: string, alt?: string }} props
 */
export function ImagePanel({ src, alt }) {
  const name = imageFileName(src)
  return html`
    <img
      class=${pictureClass(currentTheme.value)}
      src=${src}
      alt=${alt ?? name}
    />
    <${Caption}>${alt && alt !== name ? `${alt} · ${name}` : name}<//>
  `
}

/**
 * Opens an image in its floating panel, one panel per image.
 *
 * @param {object} registry - Panel registry
 * @param {string} src
 * @param {string} [alt]
 */
export function openImage(registry, src, alt) {
  return registry.openPanel(
    'image',
    { src, alt, title: alt || imageFileName(src) },
    { key: src },
  )
}
