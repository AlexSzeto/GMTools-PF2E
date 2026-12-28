// Import from Pathbuilder: a Party panel button and modal that save a
// Pathbuilder 2e export as the character's homebrew and add the PC tied to
// it, or update the homebrew of the PC already there.
import { html } from 'htm/preact'
import { useMemo, useState } from 'preact/hooks'
import { Button } from '../../custom-ui/io/button.mjs'
import { Textarea } from '../../custom-ui/io/textarea.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import {
  pathbuilderLevel,
  pathbuilderToCard,
  pathbuilderToMember,
} from '../../shared/pathbuilder.mjs'
import { memberFromCard, sameMemberName } from '../../shared/party-format.mjs'
import { sameCardName } from '../../shared/card-format.mjs'
import { saveCard } from '../cards/card-api.mjs'
import { ErrorPanel } from '../error-panel.mjs'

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
 * @param {{ members: object[], onImport: (result: object) => Promise<void>,
 *   onClose: () => void }} props
 */
export function PartyImport({ members, onImport, onClose }) {
  const [text, setText] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const paste = useMemo(() => readPaste(text), [text])
  const existing = paste?.member ? pcFor(members, paste.member.name) : null

  const run = async () => {
    if (!paste || paste.error) {
      setError(paste?.error ?? NOT_JSON)
      return
    }
    setBusy(true)
    try {
      await onImport({
        card: pathbuilderToCard(text),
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
      ${
        paste?.member &&
        html`<${Caption} data-import-plan
          >${
            existing
              ? `This updates ${existing.name}'s homebrew.`
              : `This saves ${paste.member.name} as a homebrew and adds them to the PCs.`
          }<//
        >`
      }
      <${ErrorPanel} error=${error} />
    </div>
  <//>`
}

/** The PC a character of this name is: tied to its homebrew, or named so. */
function pcFor(members, name) {
  return (
    members.find(
      (m) =>
        m.kind !== 'npc' &&
        (sameCardName(m.card, name) || sameMemberName(m.name, name)),
    ) ?? null
  )
}

/**
 * The Party panel's Import from Pathbuilder button and its modal.
 *
 * @param {{ level: number, members: object[], save: Function }} props - the
 *   panel's tools props
 */
export function PartyImportTool({ members, save }) {
  const [open, setOpen] = useState(false)

  const onImport = async ({ card, level }) => {
    const saved = await saveCard(card)
    const existing = pcFor(members, saved.name)
    const next = existing
      ? members.map((m) =>
          m === existing ? { ...m, card: saved.name, name: saved.name } : m,
        )
      : [...members, memberFromCard(saved, 'pc', members)]
    const firstCharacter = !members.some((m) => m.kind !== 'npc')
    setOpen(false)
    await save(firstCharacter ? { members: next, level } : { members: next })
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
        members=${members}
        onImport=${onImport}
        onClose=${() => setOpen(false)}
      />`
    }
  `
}
