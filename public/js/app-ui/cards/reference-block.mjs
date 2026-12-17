// A reference shown in full: a card as its stat block, or a rules entry at
// the rank its link names. The tray, documents and the Party panel use it.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { parseRulesHref } from '../../shared/rules-format.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { EntryBlock } from '../rules/entry-block.mjs'
import { fetchRulesEntry, rulesTarget } from '../rules/rules-api.mjs'
import { rulesTitle } from '../rules/rules-view.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { useStore } from '../workspace/store.mjs'
import { cardChanges, cardTarget, fetchCard } from './card-api.mjs'
import { StatBlock } from './stat-block.mjs'

// Rules entries do not change while the app runs, so one load serves every
// view of them.
const rulesEntries = new Map()

function loadRules(id) {
  if (!rulesEntries.has(id)) {
    const loading = fetchRulesEntry(id).then(({ entry }) => entry)
    loading.catch(() => rulesEntries.delete(id))
    rulesEntries.set(id, loading)
  }
  return rulesEntries.get(id)
}

/** Forgets loaded rules entries (tests). */
export function clearReferenceCache() {
  rulesEntries.clear()
}

/** The workspace target of a reference. */
export function referenceTarget(item) {
  return item.kind === 'card' ? cardTarget(item.path) : rulesTarget(item.path)
}

/** A reference's name before it loads. */
export function referenceTitle(item) {
  return item.kind === 'card' ? item.path : rulesTitle(item.path)
}

/**
 * Loads a reference: a card again whenever a card is saved anywhere, a rules
 * entry once.
 *
 * @param {{ kind: 'card'|'rules', path: string }} item
 * @param {{ loadCard?: typeof fetchCard, loadRulesEntry?: typeof loadRules }} [loaders]
 * @returns {{ entry: object|null, error: string|null }}
 */
export function useReference(
  item,
  { loadCard = fetchCard, loadRulesEntry = loadRules } = {},
) {
  const [entry, setEntry] = useState(null)
  const [error, setError] = useState(null)
  const changes = useStore(cardChanges)
  const rulesId =
    item.kind === 'rules' ? (parseRulesHref(item.path)?.id ?? null) : null
  const watched = item.kind === 'card' ? changes : 0

  useEffect(() => {
    let live = true
    if (item.kind === 'rules' && !rulesId) {
      setEntry(null)
      setError(`"${item.path}" is not a link to the rules`)
      return
    }
    const loading =
      item.kind === 'card' ? loadCard(item.path) : loadRulesEntry(rulesId)
    loading
      .then((found) => {
        if (!live) return
        setEntry(found)
        setError(null)
      })
      .catch((err) => {
        if (!live) return
        setEntry(null)
        setError(err.message)
      })
    return () => {
      live = false
    }
  }, [item.kind, item.path, watched])

  return { entry, error }
}

/**
 * A reference in full, with a rank picker for a rules entry that heightens.
 * `renderCard` draws a loaded card in place of the plain stat block (the
 * tray's editable card).
 *
 * @param {{ item: { kind: 'card'|'rules', path: string }, links?: object,
 *   renderCard?: (card: object) => any, loaders?: object }} props
 */
export function ReferenceBlock({
  item,
  links = linkActions,
  renderCard,
  loaders,
}) {
  const { entry, error } = useReference(item, loaders)
  const parsed = item.kind === 'rules' ? parseRulesHref(item.path) : null
  const [rank, setRank] = useState(parsed?.rank ?? undefined)
  if (error) return html`<${ErrorPanel} error=${error} />`
  if (!entry) return html`<${Caption}>Loading ${referenceTitle(item)}…<//>`
  if (item.kind === 'card') {
    return renderCard
      ? renderCard(entry)
      : html`<${StatBlock} card=${entry} links=${links} />`
  }
  return html`<${EntryBlock}
    entry=${entry}
    rank=${rank}
    value=${parsed?.value ?? undefined}
    onRank=${setRank}
    links=${links}
  />`
}
