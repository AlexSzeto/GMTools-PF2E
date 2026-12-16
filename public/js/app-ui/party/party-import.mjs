// Import from Pathbuilder: a Party panel button and modal that add a player
// character from a Pathbuilder 2e export, or update the one with its name,
// and can keep the character as a reference card too.
import { html } from 'htm/preact'
import { useMemo, useState } from 'preact/hooks'
import { Button } from '../../custom-ui/io/button.mjs'
import { Checkbox } from '../../custom-ui/io/checkbox.mjs'
import { Textarea } from '../../custom-ui/io/textarea.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import {
  pathbuilderLevel,
  pathbuilderToCard,
  pathbuilderToMember,
} from '../../shared/pathbuilder.mjs'
import { sameMemberName } from '../../shared/party-format.mjs'
import { saveCard } from '../cards/card-api.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { rowFromMember } from './party-panel.mjs'

const NOT_JSON =
  'That is not JSON. In Pathbuilder, use Menu, Export JSON, and paste all of it.'

/** What a paste is: `{ member }`, `{ error }`, or null when empty. */
function readPaste(text) {
  if (!text.trim()) return null
  try {
    return { member: pathbuilderToMember(text) }
  } catch (err) {
    return { error: err instanceof SyntaxError ? NOT_JSON : err.message }
  }
}

/**
 * The import modal.
 *
 * @param {{ rows: object[], onImport: (result: object) => Promise<void>,
 *   onClose: () => void }} props
 */
export function PartyImport({ rows, onImport, onClose }) {
  const [text, setText] = useState('')
  const [asCard, setAsCard] = useState(true)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const paste = useMemo(() => readPaste(text), [text])
  const existing = paste?.member
    ? rows.find((row) => sameMemberName(row.name, paste.member.name))
    : null

  const run = async () => {
    if (!paste || paste.error) {
      setError(paste?.error ?? NOT_JSON)
      return
    }
    setBusy(true)
    try {
      await onImport({
        member: paste.member,
        card: asCard ? pathbuilderToCard(text) : null,
        level: pathbuilderLevel(text),
      })
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return html`<${Modal}
    isOpen=${true}
    onClose=${onClose}
    title="Import from Pathbuilder"
    size="medium"
    footer=${html`<${HorizontalLayout} gap="small" justifyContent="flex-end">
      <${Button} type="button" size="small" color="secondary" onClick=${onClose}
        >Cancel<//
      >
      <${Button}
        type="button"
        size="small"
        disabled=${!text.trim() || busy}
        loading=${busy}
        data-import
        onClick=${run}
        >Import<//
      >
    <//>`}
  >
    <div data-party-import>
      <${Textarea}
        label="Pathbuilder 2e JSON"
        id="party-pathbuilder-json"
        size="small"
        rows=${10}
        value=${text}
        onInput=${(e) => {
          setText(e.target.value)
          setError(null)
        }}
      />
      <${Checkbox}
        label="Also save as a reference card"
        id="party-import-card"
        checked=${asCard}
        onChange=${(e) => setAsCard(e.target.checked)}
      />
      ${
        paste?.member &&
        html`<${Caption} data-import-plan
          >${
            existing
              ? `This updates ${existing.name}'s numbers.`
              : `This adds ${paste.member.name} to the party.`
          }<//
        >`
      }
      <${ErrorPanel} error=${error} />
    </div>
  <//>`
}

/**
 * The Party panel's Import from Pathbuilder button and its modal.
 *
 * @param {{ level: number, rows: object[], setRows: Function,
 *   setLevel: Function, save: Function }} props - the panel's tools props
 */
export function PartyImportTool({ rows, setRows, setLevel, save }) {
  const [open, setOpen] = useState(false)

  const onImport = async ({ member, card, level }) => {
    let saved = { ...member }
    if (card) {
      const kept = await saveCard(card)
      saved.card = kept.name
    }
    const index = rows.findIndex((row) => sameMemberName(row.name, member.name))
    const next =
      index === -1
        ? [...rows, rowFromMember(saved)]
        : rows.map((row, i) =>
            i === index
              ? { ...rowFromMember({ ...row, ...saved }), key: row.key }
              : row,
          )
    const firstCharacter = !rows.some((row) => row.name.trim())
    setRows(next)
    if (firstCharacter) setLevel(level)
    setOpen(false)
    await save(firstCharacter ? { rows: next, level } : { rows: next })
  }

  return html`
    <${Button}
      type="button"
      size="small"
      color="secondary"
      icon="user"
      onClick=${() => setOpen(true)}
      >Import from Pathbuilder<//
    >
    ${
      open &&
      html`<${PartyImport}
        rows=${rows}
        onImport=${onImport}
        onClose=${() => setOpen(false)}
      />`
    }
  `
}
