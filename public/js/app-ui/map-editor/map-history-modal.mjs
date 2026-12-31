/**
 * The History modal of a battle map: the versions DM Tools kept of it (the
 * documents' History list), a picture of the chosen one, and Restore.
 */
import { html } from 'htm/preact'
import { useCallback, useEffect, useRef } from 'preact/hooks'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { formatFileSize } from '../../custom-ui/util.mjs'
import {
  HISTORY_REASON_TEXT,
  VersionHistory,
} from '../documents/history-panel.mjs'

/** A map version's detail line: reason · tiles · size. */
export function mapHistoryDetail(entry) {
  return [
    HISTORY_REASON_TEXT[entry.reason] ?? entry.reason,
    typeof entry.tileCount === 'number'
      ? `${entry.tileCount} ${entry.tileCount === 1 ? 'tile' : 'tiles'}`
      : null,
    formatFileSize(entry.size),
  ]
    .filter(Boolean)
    .join(' · ')
}

/**
 * @param {{
 *   entry: { id: string, name: string } | null,
 *   tiles: object[],
 *   props?: object[],
 *   api: { loadMapVersion: Function, renderImage: Function },
 *   history: (id: string) => Promise<object[]>,
 *   restore: (id: string, versionId: string) => Promise<{ undo: string }>,
 *   onClose: () => void,
 * }} props - `entry` is the map whose history is open (null when closed);
 *   `tiles` and `props` are the libraries its previews are drawn with
 */
export function MapHistoryModal({
  entry,
  tiles,
  props = [],
  api,
  history,
  restore,
  onClose,
}) {
  // Pictures made for the previews, let go when the modal closes.
  const urls = useRef([])
  useEffect(
    () => () => {
      for (const url of urls.current) URL.revokeObjectURL?.(url)
      urls.current = []
    },
    [entry?.id],
  )
  const load = useCallback(() => history(entry.id), [entry?.id])

  const loadPreview = async (version) => {
    const map = await api.loadMapVersion(entry.id, version.id)
    if (!map.tiles.length && !map.props?.length) return { empty: true }
    const blob = await api.renderImage(map, tiles, { props })
    const url = URL.createObjectURL(blob)
    urls.current.push(url)
    return { url }
  }

  const renderPreview = (preview, version) => {
    if (!preview) return html`<${Caption}>Drawing the map…<//>`
    if (preview.empty)
      return html`<p data-history-preview>No tiles or props.</p>`
    return html`<img
      src=${preview.url}
      alt=${`${entry.name}, version from ${new Date(version.savedAt).toLocaleString()}`}
      data-history-preview
      style=${{
        maxWidth: '100%',
        maxHeight: '40vh',
        objectFit: 'contain',
        alignSelf: 'center',
      }}
    />`
  }

  return html`<${Modal}
    isOpen=${Boolean(entry)}
    onClose=${onClose}
    title=${entry ? `History of ${entry.name}` : ''}
    size="medium"
  >
    ${
      entry &&
      html`<${VersionHistory}
        kind="map"
        load=${load}
        loadPreview=${loadPreview}
        renderPreview=${renderPreview}
        restore=${(versionId) => restore(entry.id, versionId)}
        detail=${mapHistoryDetail}
        data-map-history
      />`
    }
  <//>`
}
