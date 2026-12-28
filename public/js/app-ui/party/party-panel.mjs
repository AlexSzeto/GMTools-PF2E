// The Party panel: the party level and one row per player character, each
// changed in place. A change is saved when a field loses focus or a select
// changes; a row without a name waits until it has one.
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
  blankMember,
  MAX_PARTY_LEVEL,
  MEMBER_NUMBERS,
  memberNumber,
} from '../../shared/party-format.mjs'
import { cardTarget } from '../cards/card-api.mjs'
import { ErrorPanel } from '../error-panel.mjs'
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

function panelClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 100%;
    & .member {
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.small.gap};
      padding-top: ${theme.spacing.small.padding};
      border-top: ${theme.border.width} ${theme.border.style}
        ${theme.colors.border.secondary};
    }
    & .line {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      gap: ${theme.spacing.small.gap};
    }
  `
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

  if (rows === null) {
    return html`<div class=${panelClass(theme)} data-party-panel>
      ${error ? html`<${ErrorPanel} error=${error} />` : html`<${Caption}>Loading the party…<//>`}
    </div>`
  }

  return html`<div class=${panelClass(theme)} data-party-panel>
    <${PanelActions} label="Party actions">
      <${Button}
        type="button"
        size="small"
        color="secondary"
        icon="plus"
        onClick=${() => setRows([...rows, rowFromMember(blankMember())])}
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
        >No characters yet. Add one, or import one from Pathbuilder.<//
      >`
    }
    ${rows.map(
      (row) =>
        html`<div class="member" key=${row.key} data-member=${row.name}>
          <div class="line">
            ${field(row, 'name', 'Name', 'normal')}
            ${field(row, 'class', 'Class', 'normal')}
            <${Input}
              label="Homebrew"
              id=${`party-${row.key}-card`}
              size="small"
              widthScale="normal"
              value=${row.card}
              onInput=${(e) => setRow(row.key, { card: e.target.value })}
              onFocusOut=${() => save()}
              buttonProps=${{
                icon: 'file-detail',
                tooltip: 'Show the homebrew',
                disabled: !row.card.trim(),
                onClick: () =>
                  links.viewTarget(cardTarget(row.card.trim()), {
                    title: row.card.trim(),
                  }),
              }}
            />
            <${Button}
              type="button"
              size="small"
              color="secondary"
              icon="trash"
              aria-label=${`Remove ${row.name || 'character'}`}
              tooltip="Remove"
              onClick=${() => setRemoving(row)}
            />
          </div>
          <div class="line">
            ${MEMBER_NUMBERS.map(({ key, label }) =>
              field(row, key, label, 'compact', 'numeric'),
            )}
          </div>
        </div>`,
    )}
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
