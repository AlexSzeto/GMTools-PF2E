// The Party panel: the party level, then the PCs and the party's NPCs, each
// a condensed homebrew card (name, class and level, and the numbers the
// table needs). A member joins by dragging a homebrew onto its list's blank
// slot and reorders by dragging within its list. See docs/party.md.
import { html } from 'htm/preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { Icon } from '../../custom-ui/layout/icon.mjs'
import { useTooltipHandlers } from '../../custom-ui/overlays/tooltip.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, H3, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { log } from '../../custom-ui/logger.mjs'
import {
  MAX_PARTY_LEVEL,
  MEMBER_NUMBERS,
  memberFromCard,
  sameMemberName,
} from '../../shared/party-format.mjs'
import { sameCardName } from '../../shared/card-format.mjs'
import { creatureType, signed } from '../../shared/rules-format.mjs'
import {
  cardChanges,
  cardTarget,
  fetchCard,
  parseCardPath,
  saveCard,
} from '../cards/card-api.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { statBlockClass } from '../rules/entry-block.mjs'
import { droppedCardTarget, isAnyCardDrag } from '../workspace/card-grid.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { dropAreaBorder } from '../workspace/drop-area.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { PanelActions } from '../workspace/panel-actions.mjs'
import { useStore } from '../workspace/store.mjs'
import { fetchParty, saveParty } from './party-api.mjs'

const LEVEL_OPTIONS = Array.from({ length: MAX_PARTY_LEVEL }, (_, i) => ({
  label: String(i + 1),
  value: String(i + 1),
}))

/** Data type a dragged party member carries: its id. */
export const MEMBER_DRAG_TYPE = 'application/x-gmtools-party-member'

/** The two lists, in the order the panel shows them. */
const LISTS = [
  {
    kind: 'pc',
    title: 'PCs',
    slot: 'Drop a homebrew character here',
    empty: 'No player characters yet.',
  },
  {
    kind: 'npc',
    title: 'NPCs',
    slot: 'Drop a homebrew creature here',
    empty: 'No NPCs travel with the party.',
  },
]

/** A member's kind; one saved before kinds is a PC. */
const kindOf = (member) => (member.kind === 'npc' ? 'npc' : 'pc')

const hasType = (event, type) =>
  Boolean(
    event.dataTransfer?.types &&
    Array.from(event.dataTransfer.types).includes(type),
  )

/** `HP 40; AC 18; Perception +9; …`, as `[label, value]` pairs that are set. */
export function memberStats(member) {
  return MEMBER_NUMBERS.filter(({ key }) => Number.isFinite(member?.[key])).map(
    ({ key, label, signed: isSigned }) => [
      key === 'maxHp' ? 'HP' : label,
      isSigned ? signed(member[key]) : String(member[key]),
    ],
  )
}

/** A homebrew card for an old member with no homebrew, from its numbers. */
export function cardFromMember(member, level) {
  const number = (value) => (Number.isFinite(value) ? value : undefined)
  const saves = {
    fort: number(member.fort),
    ref: number(member.ref),
    will: number(member.will),
  }
  return {
    name: member.name,
    class: member.class ?? '',
    level,
    size: 'med',
    traits: [],
    hp: number(member.maxHp),
    ac: number(member.ac),
    perception: number(member.perception),
    saves: Object.fromEntries(
      Object.entries(saves).filter(([, value]) => value !== undefined),
    ),
  }
}

function panelClass(theme) {
  const quiet = theme.colors.text.secondary
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 100%;
    & .list {
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.small.gap};
    }
    & .list > h3 {
      margin: 0;
    }
    & .member {
      box-sizing: border-box;
      padding: ${theme.spacing.small.padding} ${theme.spacing.medium.padding};
      background: ${theme.colors.background.card};
      border: ${theme.border.width} ${theme.border.style}
        ${theme.colors.border.secondary};
      border-radius: ${theme.border.radius.medium};
      cursor: grab;
      /* The heading's rule is a card's; here the one line under it says enough. */
      & .heading {
        align-items: center;
        border-bottom: none;
        padding-bottom: 0;
      }
    }
    & .member[data-drop='over'] {
      border: ${dropAreaBorder(theme, true)};
    }
    & .member[data-dragging] {
      opacity: 0.4;
    }
    & .who {
      display: flex;
      align-items: baseline;
      gap: ${theme.spacing.small.gap};
      min-width: 0;
    }
    & .type {
      display: flex;
      align-items: center;
      gap: ${theme.spacing.tiny.gap};
      white-space: nowrap;
    }
    & .name-link {
      padding: 0;
      font: inherit;
      color: inherit;
      background: none;
      border: none;
      text-align: left;
      cursor: pointer;
      text-decoration: underline dotted ${quiet};
      text-underline-offset: 2px;
    }
    & .name-link:hover,
    & .name-link:focus-visible {
      text-decoration: underline solid currentColor;
      outline: none;
    }
    & .from,
    & .note {
      font-size: ${theme.typography.fontSize.small};
      font-weight: ${theme.typography.fontWeight.normal};
      color: ${quiet};
    }
    & .tool {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 1.5em;
      height: 1.5em;
      padding: 0;
      border: none;
      border-radius: ${theme.border.radius.small};
      background: none;
      color: ${quiet};
      cursor: pointer;
    }
    & .tool:hover,
    & .tool:focus-visible {
      color: ${theme.colors.text.primary};
      background: ${theme.colors.background.hover};
      outline: none;
    }
    /* The blank slot after a list: the homebrew editor's blank-slot look,
       with the shared drop outline while something it takes is over it. */
    & .slot {
      box-sizing: border-box;
      padding: ${theme.spacing.small.padding};
      font-size: ${theme.typography.fontSize.small};
      color: ${quiet};
      border: ${theme.border.width} dashed ${theme.colors.border.secondary};
      border-radius: ${theme.border.radius.medium};
      opacity: 0.55;
    }
    & .slot[data-drop='over'] {
      opacity: 1;
      border: ${dropAreaBorder(theme, true)};
    }
  `
}

/** The ⋯ button: a small icon-only button with a tooltip. */
function Tool({ label, icon, onClick, ...rest }) {
  const hover = useTooltipHandlers(label)
  return html`<button
    type="button"
    class="tool"
    ...${hover}
    aria-label=${label}
    onClick=${onClick}
    ...${rest}
  >
    <${Icon} name=${icon} size="16px" />
  </button>`
}

/** The member's name: a dotted-underline button that shows its homebrew. */
function NameLink({ member, onShow }) {
  const hover = useTooltipHandlers(`Show ${member.card}`)
  return html`<button
    type="button"
    class="name-link"
    data-member-name
    ...${hover}
    onClick=${() => onShow(member)}
  >
    ${member.name}
  </button>`
}

/**
 * One member: the stat block's heading (name, then class and level) and one
 * line of numbers.
 */
function PartyMember({
  member,
  dragging,
  dropOver,
  onShow,
  onMenu,
  dragProps,
}) {
  const theme = currentTheme.value
  const stats = memberStats(member)
  const tied = member.card && !member.cardMissing
  return html`<article
    class=${`member ${statBlockClass(theme)}`}
    data-member=${member.name}
    data-kind=${kindOf(member)}
    data-dragging=${dragging ? '' : undefined}
    data-drop=${dropOver ? 'over' : undefined}
    aria-label=${member.name}
    draggable="true"
    onContextMenu=${(e) => {
      e.preventDefault()
      onMenu(member, e.clientX, e.clientY)
    }}
    ...${dragProps}
  >
    <div class="heading">
      <span class="who">
        ${
          tied
            ? html`<${NameLink} member=${member} onShow=${onShow} />`
            : html`<span>${member.name}</span>`
        }
        ${
          tied &&
          !sameCardName(member.card, member.name) &&
          html`<span class="from" data-from-card>${member.card}</span>`
        }
      </span>
      <span class="type">
        <span data-member-type>${creatureType(member)}</span>
        <${Tool}
          label=${`More for ${member.name}`}
          icon="dots-horizontal"
          data-member-menu
          aria-haspopup="menu"
          onClick=${(e) => {
            const rect = e.currentTarget.getBoundingClientRect()
            onMenu(member, rect.right, rect.bottom + 2, 'right')
          }}
        />
      </span>
    </div>
    ${
      stats.length > 0 &&
      html`<p class="line" data-member-stats>
        ${stats.map(
          ([label, value], i) =>
            html`${i > 0 ? '; ' : ''}<span class="label">${label}</span>${' '}${value}`,
        )}
      </p>`
    }
    ${
      member.cardMissing &&
      html`<p class="note" data-card-missing>
        Its homebrew, ${member.card}, is gone.
      </p>`
    }
    ${
      !member.card &&
      html`<p class="note" data-no-card>
        Not tied to a homebrew yet: Make a homebrew in its menu.
      </p>`
    }
  </article>`
}

/**
 * @param {{ links?: object, tools?: Function }} props - `tools` draws extra
 *   buttons (Pathbuilder import) from `{ level, members, save }`
 */
export function PartyPanel({ links = linkActions, tools }) {
  const theme = currentTheme.value
  const cardsChanged = useStore(cardChanges)
  const [level, setLevel] = useState(1)
  const [members, setMembers] = useState(null)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [removing, setRemoving] = useState(null)
  const [renaming, setRenaming] = useState(null)
  const [dragged, setDraggedState] = useState(null)
  // The member being dragged, read by drag events before a re-render.
  const draggedRef = useRef(null)
  const setDragged = (value) => {
    draggedRef.current = value
    setDraggedState(value)
  }
  // Where a drag would land: `{ list, id }` over a member, `{ list }` over
  // the list's slot.
  const [drop, setDrop] = useState(null)
  // The latest members and level, for saves that run after a state change.
  const latest = useRef({ level: 1, members: [] })
  latest.current = { level, members: members ?? [] }

  // The party is read again whenever a homebrew changes: its numbers come
  // from the homebrews, and a deleted homebrew takes its members along.
  // Counts saves, so a read that started before one does not undo it.
  const saves = useRef(0)
  useEffect(() => {
    const before = saves.current
    fetchParty()
      .then((party) => {
        if (saves.current !== before) return
        setLevel(party.level)
        setMembers(party.members)
      })
      .catch((err) => setError(err.message))
  }, [cardsChanged])

  /** Saves the party with these members (and level), showing them at once. */
  const save = async (next = {}) => {
    const current = { ...latest.current, ...next }
    setMembers(current.members)
    if (next.level !== undefined) setLevel(next.level)
    setSaving(true)
    saves.current += 1
    try {
      const saved = await saveParty({
        level: current.level,
        members: current.members,
      })
      setMembers(saved.members)
      setError(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const showCard = (member) =>
    links.viewTarget(cardTarget(member.card), { title: member.card })

  const editCard = (member) =>
    links
      .getLinkActions(cardTarget(member.card))
      .find((action) => action.id === 'edit')
      ?.run()

  /** An old member with no homebrew: save one from its numbers and tie it. */
  const makeCard = async (member) => {
    try {
      const saved = await saveCard(cardFromMember(member, latest.current.level))
      await save({
        members: latest.current.members.map((m) =>
          m.id === member.id ? { ...m, card: saved.name } : m,
        ),
      })
    } catch (err) {
      setError(err.message)
    }
  }

  const memberMenu = (member) => {
    const items = []
    if (member.card && !member.cardMissing) {
      items.push({
        id: 'show',
        label: 'Show the homebrew',
        icon: 'file-detail',
        run: () => showCard(member),
      })
      items.push({
        id: 'edit',
        label: 'Edit homebrew',
        icon: 'edit',
        run: () => editCard(member),
      })
    }
    if (!member.card)
      items.push({
        id: 'make',
        label: 'Make a homebrew',
        icon: 'plus',
        run: () => makeCard(member),
      })
    if (kindOf(member) === 'npc')
      items.push({
        id: 'rename',
        label: 'Rename',
        icon: 'edit',
        run: () => setRenaming({ member, text: member.name }),
      })
    items.push({
      id: 'remove',
      label: 'Remove from the party',
      icon: 'trash',
      dividerBefore: true,
      run: () => setRemoving(member),
    })
    return items
  }

  const openMenu = (member, x, y, align = 'left') =>
    showContextMenu({ x, y, align, items: memberMenu(member) })

  /** A homebrew dropped on a list: checked, then added at the end. */
  const addFromDrop = async (target, kind) => {
    if (!target || target.kind !== 'card') {
      setError(
        'Only a homebrew can join the party. Make a homebrew of a library creature first.',
      )
      return
    }
    const { name } = parseCardPath(target.path)
    let card
    try {
      card = await fetchCard(name)
    } catch (err) {
      setError(err.message)
      return
    }
    const list = latest.current.members
    if (kind === 'pc') {
      if (!String(card.class ?? '').trim()) {
        setError(
          `${card.name} has no class, so it cannot be a PC. Drop it on NPCs, or give its homebrew a class.`,
        )
        return
      }
      const twin = list.find(
        (m) =>
          kindOf(m) === 'pc' &&
          (sameCardName(m.card, card.name) ||
            sameMemberName(m.name, card.name)),
      )
      if (twin) {
        setError(`${card.name} is already in the party.`)
        return
      }
      if (list.some((m) => sameMemberName(m.name, card.name))) {
        setError(
          `The party already has a member named ${card.name}. Rename that NPC first.`,
        )
        return
      }
    }
    setError(null)
    await save({ members: [...list, memberFromCard(card, kind, list)] })
  }

  /** Moves a member onto another's place in its list, or to its list's end. */
  const moveMember = (id, kind, onto) => {
    const list = latest.current.members
    const from = list.findIndex((m) => m.id === id)
    if (from === -1 || kindOf(list[from]) !== kind) return
    const moving = list[from]
    const rest = list.filter((m) => m.id !== id)
    let at
    if (onto) {
      const target = list.findIndex((m) => m.id === onto)
      if (target === -1 || onto === id) return
      // Moving down it goes after the member it lands on, moving up before.
      const index = rest.findIndex((m) => m.id === onto)
      at = target > from ? index + 1 : index
    } else {
      // The end of its own list: after the last member of its kind.
      const last = rest.map(kindOf).lastIndexOf(kind)
      at = last + 1
    }
    const next = [...rest.slice(0, at), moving, ...rest.slice(at)]
    if (next.every((m, i) => m === list[i])) return
    save({ members: next })
  }

  /** Drag handlers for a drop target in list `kind`: a member (`id`) or the slot. */
  const dropProps = (kind, id) => {
    const takesMember = (e) =>
      hasType(e, MEMBER_DRAG_TYPE) && draggedRef.current?.kind === kind
    const takesCard = (e) => !id && isAnyCardDrag(e)
    const here = (d) => d?.list === kind && d?.id === id
    return {
      ondragover: (e) => {
        if (!takesMember(e) && !takesCard(e)) return
        e.preventDefault()
        e.stopPropagation()
        if (e.dataTransfer)
          e.dataTransfer.dropEffect = takesMember(e) ? 'move' : 'copy'
        if (id && draggedRef.current?.id === id) {
          if (drop) setDrop(null)
          return
        }
        if (!here(drop)) setDrop({ list: kind, id })
      },
      ondragleave: (e) => {
        if (e.currentTarget.contains?.(e.relatedTarget)) return
        setDrop((d) => (here(d) ? null : d))
      },
      ondrop: (e) => {
        if (takesMember(e)) {
          e.preventDefault()
          e.stopPropagation()
          const moving =
            e.dataTransfer?.getData(MEMBER_DRAG_TYPE) || draggedRef.current?.id
          setDrop(null)
          setDragged(null)
          moveMember(moving, kind, id)
          return
        }
        if (!takesCard(e)) return
        e.preventDefault()
        e.stopPropagation()
        setDrop(null)
        addFromDrop(droppedCardTarget(e), kind).catch((err) =>
          log('party', 'error', `Could not add the dropped homebrew: ${err}`),
        )
      },
    }
  }

  const memberDragProps = (member) => {
    const kind = kindOf(member)
    return {
      ondragstart: (e) => {
        if (e.target?.closest?.('button')) {
          e.preventDefault()
          return
        }
        e.dataTransfer?.setData(MEMBER_DRAG_TYPE, member.id)
        e.dataTransfer?.setData('text/plain', member.name)
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
        setDragged({ id: member.id, kind })
      },
      ondragend: () => {
        setDragged(null)
        setDrop(null)
      },
      ...dropProps(kind, member.id),
    }
  }

  if (members === null) {
    return html`<div class=${panelClass(theme)} data-party-panel>
      ${error ? html`<${ErrorPanel} error=${error} />` : html`<${Caption}>Loading the party…<//>`}
    </div>`
  }

  const renameTaken =
    renaming &&
    members.some(
      (m) =>
        m.id !== renaming.member.id && sameMemberName(m.name, renaming.text),
    )

  const rename = () => {
    const text = renaming.text.trim()
    if (!text || renameTaken) return
    const id = renaming.member.id
    setRenaming(null)
    save({
      members: latest.current.members.map((m) =>
        m.id === id ? { ...m, name: text } : m,
      ),
    })
  }

  return html`<div class=${panelClass(theme)} data-party-panel>
    <${PanelActions} label="Party actions">
      ${tools?.({ level, members, save })}
      ${saving && html`<${Caption} data-saving>Saving…<//>`}
    <//>
    <${ErrorPanel} error=${error} />
    <${Select}
      label="Party level"
      id="party-level"
      size="small"
      widthScale="compact"
      options=${LEVEL_OPTIONS}
      value=${String(level)}
      onChange=${(e) => save({ level: Number(e.target.value) })}
    />
    ${LISTS.map(({ kind, title, slot, empty }) => {
      const list = members.filter((member) => kindOf(member) === kind)
      return html`<section class="list" key=${kind} data-party-list=${kind}>
        <${H3}>${title}<//>
        ${list.length === 0 && html`<${Caption}>${empty}<//>`}
        ${list.map(
          (member) =>
            html`<${PartyMember}
              key=${member.id}
              member=${member}
              dragging=${dragged?.id === member.id}
              dropOver=${drop?.list === kind && drop?.id === member.id}
              onShow=${showCard}
              onMenu=${openMenu}
              dragProps=${memberDragProps(member)}
            />`,
        )}
        <div
          class="slot"
          data-party-slot=${kind}
          data-drop=${drop?.list === kind && !drop?.id ? 'over' : undefined}
          ...${dropProps(kind, undefined)}
        >
          ${slot}
        </div>
      </section>`
    })}
    <${Modal}
      isOpen=${renaming !== null}
      onClose=${() => setRenaming(null)}
      title=${`Rename ${renaming?.member.name ?? ''}`}
      size="small"
      footer=${html`<${HorizontalLayout} gap="small" justifyContent="flex-end">
        <${Button}
          type="button"
          size="small"
          color="secondary"
          onClick=${() => setRenaming(null)}
          >Cancel<//
        >
        <${Button}
          type="button"
          size="small"
          data-confirm="rename"
          disabled=${!renaming?.text.trim() || renameTaken}
          onClick=${rename}
          >Rename<//
        >
      <//>`}
    >
      ${
        renaming &&
        html`<form
          onSubmit=${(e) => {
            e.preventDefault()
            rename()
          }}
        >
          <${Input}
            label="Name in the party"
            id="party-rename"
            size="small"
            widthScale="full"
            value=${renaming.text}
            autoFocus
            validation=${
              renameTaken
                ? {
                    status: 'invalid',
                    message: 'The party already has a member by that name.',
                  }
                : undefined
            }
            onInput=${(e) => setRenaming({ ...renaming, text: e.target.value })}
          />
          <${Caption}
            >Initiative shows this name. Its homebrew stays
            ${renaming.member.card}.<//
          >
        </form>`
      }
    <//>
    <${Modal}
      isOpen=${removing !== null}
      onClose=${() => setRemoving(null)}
      title="Remove from the party?"
      size="small"
      footer=${html`<${HorizontalLayout} gap="small" justifyContent="flex-end">
        <${Button}
          type="button"
          size="small"
          color="secondary"
          onClick=${() => setRemoving(null)}
          >Keep<//
        >
        <${Button}
          type="button"
          size="small"
          color="danger"
          data-confirm="remove"
          onClick=${() => {
            const id = removing.id
            setRemoving(null)
            save({
              members: latest.current.members.filter((m) => m.id !== id),
            })
          }}
          >Remove<//
        >
      <//>`}
    >
      <p>
        ${removing?.name || 'This member'} leaves the party and the initiative
        list. Their homebrew stays.
      </p>
    <//>
  </div>`
}
