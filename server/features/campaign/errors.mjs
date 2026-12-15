/**
 * Errors the campaign routes answer with their own status.
 */

/** Thrown when a request names a path outside the campaign folder or a missing file. */
export class CampaignPathError extends Error {
  /**
   * @param {string} message
   * @param {number} status - HTTP status the router should answer with
   */
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

/**
 * Thrown when a save was made from an older copy of a document than the one
 * on disk. Carries the document's current text and version so the caller can
 * show the GM what changed.
 */
export class DocumentConflictError extends CampaignPathError {
  /**
   * @param {{ text: string, version: string }} current
   */
  constructor({ text, version }) {
    super('This document was changed somewhere else since it was opened', 409)
    this.text = text
    this.version = version
  }
}
