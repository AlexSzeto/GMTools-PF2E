// The Party panel: the party level and one card per player character, laid
// out like the Cards panel. Double-clicking a card's name line or its
// numbers opens those fields where they sit; a change is saved when a field
// loses focus or a select changes, and a character without a name waits
// until it has one. A card dropped on the panel joins the party.
import { html } from 'htm/preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import {
  addCardMember,
  blankMember,
  MAX_PARTY_LEVEL,
  MEMBER_NUMBERS,
  memberNumber,
} from '../../shared/party-format.mjs'
import { signed } from '../../shared/rules-format.mjs'
import { cardTarget, fetchCard } from '../cards/card-api.mjs'
import {
  endReferenceDrag,
  isReferenceDrag,
  readReferenceDrag,
} from '../cards/reference-drag.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { dropAreaBorder } from '../workspace/drop-area.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { PanelActions } from '../workspace/panel-actions.mjs'
import { fetchParty, saveParty } from './party-api.mjs'

const LEVEL_OPTIONS = Array.from({ length: MAX_PARTY_LEVEL }, (_, i) => ({
  label: String(i + 1),
  value: String(i + 1),
}))

let nextRowKey = 1

/** A row of the panel: a member with a key and its numbers as text. */
export function rowFromMember(member) {
  const row = { ...member, key: nextRowKey++ }
  for (const { key } of MEMBER_NUMBERS) {
    row[key] = Number.isInteger(member[key]) ? String(member[key]) : ''
  }
  row.class = member.class ?? ''
  row.card = member.card ?? ''
  return row
}

/** The member a row saves as. */
export function memberFromRow(row) {
  const { key, ...member } = row
  member.name = String(member.name ?? '').trim()
  member.class = String(member.class ?? '').trim()
  member.card = String(member.card ?? '').trim()
  for (const { key: field } of MEMBER_NUMBERS) {
    member[field] = memberNumber(member[field])
  }
  return member
}

/** The narrowest a character card gets. */
const MEMBER_CARD_WIDTH = '260px'

function panelClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 100%;
    min-height: 100%;
    box-sizing: border-box;
    border: ${dropAreaBorder(theme, false)};
    &[data-drop-over] {
      border: ${dropAreaBorder(theme, true)};
    }
    & .members {
      display: grid;
      grid-template-columns: repeat(
        auto-fill,
        minmax(min(${MEMBER_CARD_WIDTH}, 100%), 1fr)
      );
      gap: ${theme.spacing.medium.gap};
      align-items: start;
    }
    & .member {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.small.gap};
      padding: ${theme.spacing.medium.padding};
      border: ${theme.border.width} ${theme.border.style}
        ${theme.colors.border.secondary};
      border-radius: ${theme.border.radius.medium};
      background: ${theme.colors.background.secondary};
      line-height: 1.45;
    }
    & .heading {
      display: flex;
      justify-content: space-between;
      gap: ${theme.spacing.small.gap};
      padding-bottom: ${theme.spacing.small.padding};
      border-bottom: 1px ${theme.border.style} ${theme.colors.border.secondary};
      font-weight: 700;
      text-transform: uppercase;
      cursor: text;
    }
    & .stat {
      margin: 0;
      cursor: text;
    }
    & .stat b {
      font-weight: 700;
    }
    & .fields {
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.small.gap};
      padding: ${theme.spacing.small.padding};
      border: 1px ${theme.border.style} ${theme.colors.border.highlight};
      border-radius: ${theme.border.radius.small};
      background: ${theme.colors.background.primary};
    }
    & .numbers {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(64px, 1fr));
      gap: ${theme.spacing.small.gap};
    }
    & .member-buttons {
      position: absolute;
      top: ${theme.spacing.small.padding};
      right: ${theme.spacing.small.padding};
      display: flex;
      gap: ${theme.spacing.tiny.gap};
      opacity: 0;
      transition: opacity 0.12s;
    }
    & .member:hover .member-buttons,
    & .member:focus-within .member-buttons {
      opacity: 1;
    }
  `
}

const numberText = (value, isSigned) => {
  const n = memberNumber(value)
  if (n === null) return '—'
  return isSigned ? signed(n) : String(n)
}

/**
 * @param {{ links?: object, tools?: Function }} props - `tools` draws extra
 *   buttons (Pathbuilder import) from `{ party, rows, setRows, save }`
 */
export function PartyPanel({ links = linkActions, tools }) {
  const theme = currentTheme.value
  const [level, setLevel] = useState(1)
  const [rows, setRows] = useState(null)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [removing, setRemoving] = useState(null)
  const [open, setOpen] = useState(null)
  const [dropOver, setDropOver] = useState(false)
  // The latest rows and level, for saves that run after a state change.
  const latest = useRef({ level: 1, rows: [] })
  latest.current = { level, rows: rows ?? [] }

  useEffect(() => {
    fetchParty()
      .then((party) => {
        setLevel(party.level)
        setRows(party.members.map(rowFromMember))
      })
      .catch((err) => setError(err.message))
  }, [])

  /** Saves the party as it stands, leaving out rows that have no name yet. */
  const save = async (next = {}) => {
    const current = { ...latest.current, ...next }
    const party = {
      level: current.level,
      members: current.rows.map(memberFromRow).filter((member) => member.name),
    }
    setSaving(true)
    try {
      await saveParty(party)
      setError(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const setRow = (key, patch) =>
    setRows((list) =>
      list.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    )

  const field = (row, name, label, widthScale, inputMode) =>
    html`<${Input}
      label=${label}
      id=${`party-${row.key}-${name}`}
      size="small"
      widthScale=${widthScale}
      inputMode=${inputMode}
      value=${row[name]}
      onInput=${(e) => setRow(row.key, { [name]: e.target.value })}
      onFocusOut=${() => save()}
    />`

  const showCard = (row) =>
    links.viewTarget(cardTarget(row.card.trim()), { title: row.card.trim() })

  // A card dropped on the panel joins the party, or links the character of
  // its name to it.
  const dragOver = (event) => {
    if (!isReferenceDrag(event)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    setDropOver(true)
  }
  const dragLeave = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setDropOver(false)
  }
  const drop = async (event) => {
    if (!isReferenceDrag(event)) return
    event.preventDefault()
    setDropOver(false)
    const item = readReferenceDrag(event)
    endReferenceDrag()
    if (item?.kind !== 'card') return
    try {
      const card = await fetchCard(item.path)
      const members = latest.current.rows.map(memberFromRow)
      const party = addCardMember(
        { level: latest.current.level, members },
        card,
      )
      const next = party.members.map((member, index) => {
        const row = latest.current.rows[index]
        return row ? { ...row, card: member.card } : rowFromMember(member)
      })
      setRows(next)
      save({ rows: next })
    } catch (err) {
      setError(err.message)
    }
  }

  const memberMenu = (event, row) => {
    event.preventDefault()
    showContextMenu({
      x: event.clientX,
      y: event.clientY,
      items: [
        {
          id: 'edit-name',
          label: 'Edit name, class and card',
          icon: 'edit',
          run: () => setOpen({ key: row.key, section: 'heading' }),
        },
        {
          id: 'edit-numbers',
          label: 'Edit numbers',
          icon: 'edit',
          run: () => setOpen({ key: row.key, section: 'numbers' }),
        },
        ...(row.card.trim()
          ? [
              {
                id: 'show-card',
                label: 'Show the card',
                icon: 'file-detail',
                run: () => showCard(row),
              },
            ]
          : []),
        {
          id: 'remove',
          label: 'Remove from the party…',
          icon: 'trash',
          dividerBefore: true,
          run: () => setRemoving(row),
        },
      ],
    })
  }

  const isOpen = (row, section) =>
    open?.key === row.key && open.section === section
  const close = (event) => {
    if (event.key !== 'Escape') return
    event.stopPropagation()
    save()
    setOpen(null)
  }
  const doneButton = html`<div>
    <${Button}
      type="button"
      size="small"
      icon="check"
      data-section-done
      onClick=${() => {
        save()
        setOpen(null)
      }}
      >Done<//
    >
  </div>`

  const memberCard = (row) =>
    html`<div
      class="member"
      key=${row.key}
      data-member=${row.name}
      onContextMenu=${(event) => memberMenu(event, row)}
    >
      ${
        isOpen(row, 'heading')
          ? html`<div
              class="fields"
              data-member-fields="heading"
              onKeyDown=${close}
            >
              ${field(row, 'name', 'Name', 'full')}
              ${field(row, 'class', 'Class', 'full')}
              <${Input}
                label="Card"
                id=${`party-${row.key}-card`}
                size="small"
                widthScale="full"
                value=${row.card}
                onInput=${(e) => setRow(row.key, { card: e.target.value })}
                onFocusOut=${() => save()}
                buttonProps=${{
                icon: 'file-detail',
                title: 'Show the card',
                disabled: !row.card.trim(),
                onClick: () => showCard(row),
              }}
              />
              ${doneButton}
            </div>`
          : html`<div
              class="heading"
              data-section="heading"
              title="Double-click to edit"
              onDblClick=${() => setOpen({ key: row.key, section: 'heading' })}
            >
              <span>${row.name || 'Unnamed'}</span>
              <span>${row.class}</span>
            </div>`
      }
      ${
        isOpen(row, 'numbers')
          ? html`<div
              class="fields"
              data-member-fields="numbers"
              onKeyDown=${close}
            >
              <div class="numbers">
                ${MEMBER_NUMBERS.map(({ key, label }) =>
                field(row, key, label, 'compact', 'numeric'),
              )}
              </div>
              ${doneButton}
            </div>`
          : html`<div
              data-section="numbers"
              title="Double-click to edit"
              onDblClick=${() => setOpen({ key: row.key, section: 'numbers' })}
            >
              <p class="stat" data-stat="Perception">
                <b>Perception</b> ${numberText(row.perception, true)}
              </p>
              <p class="stat" data-stat="Defenses">
                <b>AC</b> ${numberText(row.ac)}; <b>Fort</b>${' '}
                ${numberText(row.fort, true)}, <b>Ref</b>${' '}
                ${numberText(row.ref, true)}, <b>Will</b>${' '}
                ${numberText(row.will, true)}
              </p>
              <p class="stat" data-stat="HP">
                <b>HP</b> ${numberText(row.maxHp)}
              </p>
            </div>`
      }
      ${
        row.card.trim() &&
        !isOpen(row, 'heading') &&
        html`<p class="stat" data-stat="Card">
          <b>Card</b>${' '}
          <a
            href="#"
            onClick=${(event) => {
            event.preventDefault()
            showCard(row)
          }}
            >${row.card}</a
          >
        </p>`
      }
      <div class="member-buttons">
        <${Button}
          type="button"
          size="tiny"
          color="secondary"
          icon="trash"
          aria-label=${`Remove ${row.name || 'character'}`}
          title="Remove"
          onClick=${() => setRemoving(row)}
        />
      </div>
    </div>`

  if (rows === null) {
    return html`<div class=${panelClass(theme)} data-party-panel>
      ${error ? html`<${ErrorPanel} error=${error} />` : html`<${Caption}>Loading the party…<//>`}
    </div>`
  }

  return html`<div
    class=${panelClass(theme)}
    data-party-panel
    data-drop-over=${dropOver ? '' : undefined}
    ondragover=${dragOver}
    ondragleave=${dragLeave}
    ondrop=${drop}
  >
    <${PanelActions} label="Party actions">
      <${Button}
        type="button"
        size="small"
        color="secondary"
        icon="plus"
        onClick=${() => {
          const row = rowFromMember(blankMember())
          setRows([...rows, row])
          setOpen({ key: row.key, section: 'heading' })
        }}
        >Add character<//
      >
      ${tools?.({ level, rows, setRows, setLevel, save })}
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
      onChange=${(e) => {
        const next = Number(e.target.value)
        setLevel(next)
        save({ level: next })
      }}
    />
    ${
      rows.length === 0 &&
      html`<${Caption}
        >No characters yet. Add one, import one from Pathbuilder, or drop a card
        here.<//
      >`
    }
    ${rows.length > 0 && html`<div class="members">${rows.map(memberCard)}</div>`}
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
            const next = rows.filter((row) => row.key !== removing.key)
            setRows(next)
            setRemoving(null)
            save({ rows: next })
          }}
          >Remove<//
        >
      <//>`}
    >
      <p>
        ${removing?.name || 'This character'} leaves the party. Their reference
        card, if any, stays.
      </p>
    <//>
  </div>`
}
