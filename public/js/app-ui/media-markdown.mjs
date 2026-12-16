// The markdown a picked image or audio track becomes in a document: inline
// images and `audio:` links (a music preview the document's width).

/** "portrait-iga" → "Portrait Iga". */
export function imageTitle(name) {
  return String(name ?? '')
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ')
}

/** An image's text: its library label, or a title from its file name. */
export function imageText(image) {
  return (image.label || imageTitle(image.name)).replace(/[[\]]/g, '')
}

function encodePath(path) {
  return path.split('/').map(encodeURIComponent).join('/')
}

/**
 * The markdown for an image, with each path segment URL-encoded: an inline
 * image, or with `asLink` a link to it.
 */
export function imageMarkdown(image, { asLink = false } = {}) {
  return `${asLink ? '' : '!'}[${imageText(image)}](${encodePath(image.path)})`
}

/**
 * The markdown for an audio track: `[Label](audio:path)`, which a document
 * shows as a music preview. The label falls back to a title from the file
 * name.
 *
 * @param {{ path: string, label?: string }} track - Path under `audio/`
 */
export function audioMarkdown(track) {
  const name = track.path
    .split('/')
    .pop()
    .replace(/\.[^.]+$/, '')
  const label = (track.label || imageTitle(name)).replace(/[[\]]/g, '')
  return `[${label}](audio:${encodePath(track.path)})`
}
