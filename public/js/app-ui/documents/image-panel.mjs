// Names for images shown from documents.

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
