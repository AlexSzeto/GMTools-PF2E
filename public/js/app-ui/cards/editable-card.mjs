// A card that edits in place. Double-clicking a section of its stat block
// (the name line, Perception and skills, the defenses, speed, strikes,
// spellcasting, abilities, feats or the description) opens that section's
// fields where it sits; the rest of the card shows the changes as they are
// typed. Changes save on their own a moment after typing stops; a new name
// is saved when the section closes, so the card keeps its place meanwhile.
// The card's right-click menu opens any section (also one the card does not
// have yet), builds it from GM Core tables, imports a Pathbuilder character
// or deletes the card. See docs/cards.md.
import { html } from 'htm/preact'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { findByName } from '../rules/rules-api.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { createStore, useStore } from '../workspace/store.mjs'
import { removeFromTray, renameInTray } from '../workspace/tray-store.mjs'
import { deleteCard, saveCard } from './card-api.mjs'
import { cardFromDraft, draftFromCard, withSpellIds } from './card-draft.mjs'
import {
  CARD_SECTIONS,
  FieldPrefix,
  IllustrationPicker,
  SectionFields,
} from './card-fields.mjs'
import {
  CreatureBuilder,
  PathbuilderImport,
  mergeBuilt,
} from './creature-builder-panel.mjs'
import { StatBlock } from './stat-block.mjs'

/** How long after the last change a card saves, in milliseconds. */
export const AUTOSAVE_DELAY = 800

/**
 * A card to open for editing as soon as it shows in the Cards panel:
 * `{ name, section }`, taken by the first editable card of that name that
 * takes requests.
 */
export const cardEditRequest = createStore(null)

/** Asks the Cards panel to open a card's section for editing. */
export function requestCardEdit(name, section = 'heading') {
  cardEditRequest.value = { name, section }
}

// Where each part of the stat block belongs.
const STAT_SECTIONS = {
  Perception: 'senses',
  Languages: 'senses',
  Skills: 'senses',
  Attributes: 'senses',
  Items: 'senses',
  Defenses: 'defenses',
  HP: 'defenses',
  Speed: 'speed',
  Feats: 'feats',
}

/**
 * The section of a card's stat block that `node` is in, or null.
 *
 * @param {Element} node
 */
export function sectionAt(node) {
  const hit = node?.closest?.(
    '[data-section],[data-stat],[data-strike],[data-spellcasting],[data-ability],[data-traits]',
  )
  if (!hit) return null
  if (hit.hasAttribute('data-section')) return hit.getAttribute('data-section')
  if (hit.hasAttribute('data-stat'))
    return STAT_SECTIONS[hit.getAttribute('data-stat')] ?? null
  if (hit.hasAttribute('data-strike')) return 'strikes'
  if (hit.hasAttribute('data-spellcasting')) return 'spellcasting'
  if (hit.hasAttribute('data-ability')) return 'abilities'
  return 'heading'
}

/**
 * The items a card adds to the right-click menu of what holds it, put on
 * the event by the card. A holder's menu lists them first.
 *
 * @param {Event} event
 * @returns {object[]}
 */
export function cardMenuItems(event) {
  return event?.cardMenu ?? []
}

/**
 * A holder's right-click menu: the card's own items (when an editable card
 * was clicked), then the holder's, less the link action that edits the card
 * elsewhere.
 *
 * @param {Event} event
 * @param {object[]} items - The holder's items
 */
export function withCardMenu(event, items) {
  const own = cardMenuItems(event)
  if (own.length === 0) return items
  const rest = items.filter((item) => item.id !== 'edit')
  return [
    ...own,
    ...rest.map((item, index) =>
      index === 0 ? { ...item, dividerBefore: true } : item,
    ),
  ]
}

function cardClass(theme) {
  return css`
    & [data-stat-block] [data-section],
    & [data-stat-block] [data-stat],
    & [data-stat-block] [data-strike],
    & [data-stat-block] [data-spellcasting],
    & [data-stat-block] [data-ability],
    & [data-stat-block] [data-traits] {
      cursor: text;
    }
    & .section-editor {
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.small.gap};
      padding: ${theme.spacing.small.padding};
      border: 1px ${theme.border.style} ${theme.colors.border.highlight};
      border-radius: ${theme.border.radius.small};
      background: ${theme.colors.background.primary};
      cursor: auto;
    }
    & .section-editor .rows {
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.small.gap};
      list-style: none;
      margin: 0;
      padding: 0;
    }
    & .section-editor .row {
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.small.gap};
      padding: ${theme.spacing.small.padding};
      border: 1px ${theme.border.style} ${theme.colors.border.secondary};
      border-radius: ${theme.border.radius.small};
    }
    & .section-editor .numbers {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(64px, 1fr));
      gap: ${theme.spacing.small.gap};
    }
  `
}

let nextPrefix = 0

/**
 * @param {{ card: object, links?: object, find?: typeof findByName,
 *   save?: typeof saveCard, remove?: typeof deleteCard,
 *   takesRequests?: boolean, delay?: number }} props - `takesRequests`
 *   lets `requestCardEdit` open this card (the Cards panel's cards do)
 */
export function EditableCard({
  card,
  links = linkActions,
  find = findByName,
  save = saveCard,
  remove = deleteCard,
  takesRequests = false,
  delay = AUTOSAVE_DELAY,
}) {
  const theme = currentTheme.value
  const [section, setSection] = useState(null)
  const [draft, setDraft] = useState(null)
  const [status, setStatus] = useState(null)
  const [error, setError] = useState(null)
  const [modal, setModal] = useState(null)
  const root = useRef(null)
  const name = useRef(card.name)
  const timer = useRef(null)
  const queue = useRef(Promise.resolve())
  const prefix = useMemo(() => `card-edit-${++nextPrefix}`, [])
  const request = useStore(cardEditRequest)

  if (!section) name.current = card.name

  // Saves the draft. While a section is open the card keeps its saved name,
  // so whatever shows it keeps finding it; `rename` saves the new one.
  const store = (next, { rename = false } = {}) => {
    clearTimeout(timer.current)
    timer.current = null
    const run = async () => {
      if (!next.name.trim()) {
        setError('A card needs a name.')
        return false
      }
      setStatus('saving')
      try {
        const from = name.current
        const out = cardFromDraft(next)
        if (!rename) out.name = from
        const saved = await save(await withSpellIds(out, find), from)
        if (saved.name !== from) {
          name.current = saved.name
          renameInTray('card', from, saved.name)
        }
        setError(null)
        setStatus('saved')
        return true
      } catch (err) {
        setError(err.message)
        setStatus(null)
        return false
      }
    }
    queue.current = queue.current.then(run)
    return queue.current
  }

  const open = (next) => {
    if (section && draft && timer.current) store(draft)
    setDraft(draft ?? draftFromCard(card))
    setSection(next)
    setError(null)
  }

  const finish = async () => {
    if (!draft) return
    const renamed = draft.name.trim() !== name.current
    const done =
      timer.current || renamed ? await store(draft, { rename: renamed }) : true
    if (!done) return
    setSection(null)
    setDraft(null)
    setStatus(null)
  }

  const patch = (fields) => {
    const next = { ...draft, ...fields }
    setDraft(next)
    setStatus('changed')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => store(next), delay)
  }

  useEffect(() => () => clearTimeout(timer.current), [])

  useEffect(() => {
    if (!takesRequests || !request) return
    if (request.name.toLowerCase() !== card.name.toLowerCase()) return
    cardEditRequest.value = null
    open(request.section)
  }, [takesRequests, request, card.name])

  // Text in the open fields selects with the mouse rather than dragging the
  // card out, so whatever holds the card stops being draggable meanwhile.
  useEffect(() => {
    const holder = root.current?.closest('[draggable="true"]')
    if (!section || !holder) return
    holder.setAttribute('draggable', 'false')
    return () => holder.setAttribute('draggable', 'true')
  }, [Boolean(section)])

  const replaceWith = async (built, keepName) => {
    setModal(null)
    const current = draft ? cardFromDraft(draft) : card
    const next = draftFromCard(mergeBuilt(current, built, { keepName }))
    setDraft(next)
    setSection(section ?? 'heading')
    await store(next, { rename: next.name.trim() !== name.current })
  }

  const confirmDelete = async () => {
    setModal(null)
    try {
      clearTimeout(timer.current)
      await remove(name.current)
      removeFromTray({ kind: 'card', path: name.current })
    } catch (err) {
      setError(err.message)
    }
  }

  const menu = (event) => {
    event.cardMenu = [
      ...CARD_SECTIONS.map(([key, label]) => ({
        id: `edit-${key}`,
        label: `Edit ${label.toLowerCase()}`,
        icon: 'edit',
        run: () => open(key),
      })),
      {
        id: 'build',
        label: 'Build from tables…',
        icon: 'dice-5',
        dividerBefore: true,
        run: () => setModal('build'),
      },
      {
        id: 'import',
        label: 'Import from Pathbuilder…',
        icon: 'user',
        run: () => setModal('import'),
      },
      {
        id: 'delete-card',
        label: 'Delete card…',
        icon: 'trash',
        run: () => setModal('delete'),
      },
    ]
  }

  const shown = draft ? { ...cardFromDraft(draft), name: draft.name } : card
  const fields =
    section &&
    html`<${FieldPrefix.Provider} value=${prefix}>
      <div
        onKeyDown=${(event) => {
          if (event.key !== 'Escape') return
          event.stopPropagation()
          finish()
        }}
      >
        <${SectionFields}
          section=${section}
          draft=${draft}
          patch=${patch}
          onPickPicture=${() => setModal('picture')}
        />
      </div>
      <${ErrorPanel} error=${error} />
      <${HorizontalLayout} gap="small" alignItems="center">
        <${Caption} data-save-status=${status ?? ''}
          >${
            status === 'saving'
              ? 'Saving…'
              : status === 'saved'
                ? 'Saved'
                : status === 'changed'
                  ? 'Saves when you stop typing'
                  : ''
          }<//
        >
        <span style=${{ flex: 1 }}></span>
        <${Button}
          type="button"
          size="small"
          icon="check"
          data-section-done
          onClick=${finish}
          >Done<//
        >
      <//>
    <//>`

  return html`<div
    ref=${root}
    class=${cardClass(theme)}
    data-editable-card=${card.name}
    data-editing=${section ?? undefined}
    title=${section ? undefined : 'Double-click a section to edit it'}
    onDblClick=${(event) => {
      event.stopPropagation()
      if (event.target.closest('[data-section-editor]')) return
      const at = sectionAt(event.target)
      if (at) open(at)
    }}
    onContextMenu=${menu}
  >
    <${StatBlock}
      card=${shown}
      links=${links}
      editing=${section}
      editor=${fields}
    />
    ${!section && html`<${ErrorPanel} error=${error} />`}
    ${
      modal === 'picture' &&
      html`<${IllustrationPicker}
        onClose=${() => setModal(null)}
        onPick=${(path) => {
          setModal(null)
          patch({ illustration: path })
        }}
      />`
    }
    ${
      modal === 'build' &&
      html`<${CreatureBuilder}
        draft=${draft ?? draftFromCard(card)}
        onUse=${(built) => replaceWith(built, true)}
        onClose=${() => setModal(null)}
      />`
    }
    ${
      modal === 'import' &&
      html`<${PathbuilderImport}
        onUse=${(built) => replaceWith(built, false)}
        onClose=${() => setModal(null)}
      />`
    }
    ${
      modal === 'delete' &&
      html`<${Modal}
        isOpen=${true}
        onClose=${() => setModal(null)}
        title=${`Delete ${name.current}?`}
        size="small"
        footer=${html`<${HorizontalLayout}
          gap="small"
          justifyContent="flex-end"
        >
          <${Button}
            type="button"
            size="small"
            color="secondary"
            onClick=${() => setModal(null)}
            >Keep it<//
          >
          <${Button}
            type="button"
            size="small"
            data-confirm="delete"
            onClick=${confirmDelete}
            >Delete card<//
          >
        <//>`}
      >
        <${Caption}>Links to this card in documents will find nothing.<//>
      <//>`
    }
  </div>`
}
