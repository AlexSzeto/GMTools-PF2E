// The visual card editor column: the card drawn as its finished stat block,
// at normal size, where every value is a slot. A filled slot shows its value;
// an empty one is a blank slot (a faded dashed box holding the field's hint).
// Each list ends in a blank slot that adds an entry, and its entries reorder
// by drag and drop. A slot opens the field panel (one field, focused) or, for
// a strike, ability, spellcasting group, skill, weakness or resistance, a
// modal. Numbers with a GM Core table keep their tier, roll and adjustment
// while the card is open (visual-draft.mjs). It is the app's card editor.
// See docs/cards.md.
import { html } from 'htm/preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { Textarea } from '../../custom-ui/io/textarea.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { blankCard, formatList, parseList } from '../../shared/card-format.mjs'
import { strikeDamage } from '../../shared/creature-builder.mjs'
import { TIERS } from '../../shared/gm-core-tables.mjs'
import {
  ACTIONS,
  ACTION_CHOICES,
  ATTRIBUTES,
  SAVES,
  SIZES,
  signed,
} from '../../shared/rules-format.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import {
  ActionGlyph,
  EntryText,
  statBlockClass,
} from '../rules/entry-block.mjs'
import { findByName } from '../rules/rules-api.mjs'
import {
  HeaderActions,
  PanelActions,
  PanelMenuButton,
} from '../workspace/panel-actions.mjs'
import { createStore, useStore } from '../workspace/store.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import {
  CARD_ART_PREFIX,
  cardImageSrc,
  deleteCard,
  fetchCard,
  saveCard,
} from './card-api.mjs'
import { campaignImagePath } from '../documents/document-renderers.mjs'
import { BuildFromTables } from './build-from-tables.mjs'
import { withSpellIds } from './card-draft.mjs'
import { ImageActionsImg } from '../images/image-actions.mjs'
import { dropAreaBorder } from '../workspace/drop-area.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import {
  endImageDrag,
  isImageDrag,
  readImageDrag,
} from '../images/image-drag.mjs'
import { ImagePickerModal } from '../images/image-picker-modal.mjs'
import { PathbuilderImport } from './pathbuilder-import.mjs'
import { CoreNumberField, FieldPanel, numberText } from './field-panel.mjs'
import {
  applyBuild,
  cardFromVisual,
  core,
  coreValue,
  moveItem,
  newUid,
  rerollAll,
  setLevel,
  visualFromCard,
  withDamageDice,
} from './visual-draft.mjs'

export { withDamageDice }

/** The column kind of the card editor. Its path is the card's name. */
export const CARD_VISUAL_EDITOR_KIND = 'card-visual-editor'

/**
 * The column kind the retired form editor had. A saved layout may still hold
 * one, so it opens this editor too.
 */
export const CARD_EDITOR_KIND = 'card-editor'

/** The visual editor's target for a card, or a new card when `name` is empty. */
export function visualEditorTarget(name = '') {
  return { kind: CARD_VISUAL_EDITOR_KIND, path: name }
}

/** The card editor's title for a card. */
export function visualEditorTitle(name) {
  return name ? `Edit ${name}` : 'New Homebrew'
}

/**
 * A card the new-card editor starts from: set by `openVisualCardEditorWith`,
 * taken by the editor when it opens (or at once, when it is already open).
 */
export const startingCard = createStore(null)

/**
 * Opens the new-card editor filled in from `card` (a library creature made
 * into a card), or puts `card` into the new-card editor already open.
 */
export function openVisualCardEditorWith(state, card) {
  startingCard.value = card
  return openVisualCardEditor(state)
}

/** Opens the visual editor beside, or focuses it where it is. */
export function openVisualCardEditor(state, name = '') {
  return state.openColumn(visualEditorTarget(name), {
    placement: 'beside',
    title: visualEditorTitle(name),
  })
}

const ACTION_OPTIONS = ACTION_CHOICES.map((action) => ({
  label: ACTIONS[action].label,
  value: action,
}))

const ABILITY_ACTION_OPTIONS = [
  { label: 'No action', value: '' },
  ...ACTION_OPTIONS,
]

const SIZE_OPTIONS = Object.entries(SIZES).map(([value, label]) => ({
  label,
  value,
}))

const RARITY_OPTIONS = ['common', 'uncommon', 'rare', 'unique'].map(
  (value) => ({ label: value, value }),
)

const RANGE_OPTIONS = [
  { label: 'Melee', value: 'melee' },
  { label: 'Ranged', value: 'ranged' },
]

const CATEGORY_OPTIONS = [
  { label: 'Top (senses, interaction)', value: 'interaction' },
  { label: 'Defenses', value: 'defensive' },
  { label: 'Attacks', value: 'offensive' },
]

const CASTING_OPTIONS = [
  { label: 'Innate', value: 'innate' },
  { label: 'Prepared', value: 'prepared' },
  { label: 'Spontaneous', value: 'spontaneous' },
  { label: 'Focus', value: 'focus' },
  { label: 'Ritual', value: 'ritual' },
]

const DAMAGE_TIER_OPTIONS = [
  { label: 'None', value: '' },
  ...TIERS.slice(0, 4).map((label, value) => ({ label, value: String(value) })),
]

/** Where each ability category sits on the card, and its add slot's prompt. */
const ABILITY_SECTIONS = {
  interaction: 'add interaction ability',
  defensive: 'add defensive ability',
  offensive: 'add offensive ability',
}

/**
 * A blank slot's text is the section's name, in lowercase: "set …" for a
 * single value, "add …" for a list's next entry. Example values stay in the
 * panel and modal inputs.
 */
const setPrompt = (text) => `set ${text.toLowerCase()}`
const addPrompt = (text) => `add ${text.toLowerCase()}`

function editorClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 100%;
    & .card {
      padding: ${theme.spacing.medium.padding};
      border: 1px ${theme.border.style} ${theme.colors.border.secondary};
      border-radius: ${theme.border.radius.small};
    }
    & .slot {
      cursor: pointer;
      border-radius: ${theme.border.radius.small};
      outline: none;
    }
    & .slot:hover,
    & .slot:focus-visible {
      background: ${theme.colors.background.hover};
      box-shadow: 0 0 0 2px ${theme.colors.background.hover};
    }
    & .blank {
      display: inline-block;
      min-width: 3em;
      padding: 0 ${theme.spacing.small.padding};
      font-weight: ${theme.typography.fontWeight.normal};
      text-transform: none;
      letter-spacing: normal;
      color: ${theme.colors.text.secondary};
      border: 2px dashed ${theme.colors.border.secondary};
      border-radius: ${theme.border.radius.small};
      opacity: 0.55;
      cursor: text;
      outline: none;
    }
    & .blank:hover,
    & .blank:focus-visible {
      opacity: 1;
      background: ${theme.colors.background.hover};
    }
    & .blank.block {
      display: block;
      min-height: 2.2em;
      box-sizing: border-box;
    }
    & [draggable='true'] {
      cursor: grab;
    }
    & [data-dragging] {
      opacity: 0.4;
    }
    & [data-drop-over] {
      outline: 2px dashed ${theme.colors.border.highlight};
      outline-offset: 1px;
    }
    & .heading .slot,
    & .heading .blank {
      font-weight: inherit;
    }
    /* The illustration (sized by the stat block) takes dropped images. */
    & .illustration-area {
      border: ${dropAreaBorder(theme, false)};
      border-radius: ${theme.border.radius.small};
    }
    & .illustration-area[data-dropping] {
      border: ${dropAreaBorder(theme, true)};
    }
    & .illustration-area .illustration {
      cursor: pointer;
    }
  `
}

/**
 * A slot on the card: its value, or a blank slot with `hint` when `empty`.
 * Enter and Space open it like a click.
 */
function Slot({ empty, hint, onOpen, block = false, children, ...rest }) {
  const onKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onOpen(e)
    }
  }
  return empty
    ? html`<span
        class=${block ? 'blank block' : 'blank'}
        role="button"
        tabindex="0"
        data-blank-slot=${hint}
        onClick=${onOpen}
        onKeyDown=${onKeyDown}
        ...${rest}
        >${hint}</span
      >`
    : html`<span
        class="slot"
        role="button"
        tabindex="0"
        onClick=${onOpen}
        onKeyDown=${onKeyDown}
        ...${rest}
        >${children}</span
      >`
}

/** Parts joined with `separator`. */
function joined(parts, separator = ', ') {
  return parts.flatMap((part, i) => (i > 0 ? [separator, part] : [part]))
}

/** A bold label, as the stat block draws one. */
// The trailing space keeps a filled value off its label: htm drops the
// newline between a label and the slot on the next template line.
/** The drop spot of a list's blank slot: the end of the list. */
const END = 'end'

const label = (text) => [html`<span class="label">${text}</span>`, ' ']

/** `cold iron 5 (except magical)` */
function amountText(amount) {
  const value = coreValue(amount.value)
  return [amount.type, value ?? '', amount.note ? `(${amount.note})` : '']
    .filter((part) => part !== '')
    .join(' ')
}

/** A strike as its stat block line, without the leading label. */
function strikeText(strike) {
  const bonus = coreValue(strike.bonus)
  return [
    html`<${ActionGlyph} actions=${strike.actions || '1'} />`,
    ' ',
    strike.name,
    bonus !== null ? ` ${signed(bonus)}` : '',
    strike.traits?.length ? ` (${strike.traits.join(', ')})` : '',
    strike.damage ? [', ', label('Damage'), ' ', strike.damage] : '',
  ]
}

/** A spellcasting group as one line. */
function spellcastingText(group) {
  const dc = coreValue(group.dc)
  const attack = coreValue(group.attack)
  const head = [
    dc !== null ? `DC ${dc}` : null,
    attack !== null ? `attack ${signed(attack)}` : null,
    Number.isFinite(group.focusPoints)
      ? `${group.focusPoints} Focus Points`
      : null,
  ].filter(Boolean)
  const ranks = String(group.ranks ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  return [label(group.name), ' ', [...head, ...ranks].join('; ')]
}

// ---------------------------------------------------------------------------
// Modals for compound entries
// ---------------------------------------------------------------------------

/** Focuses the element with `id` once a modal has drawn it. */
function useFocusOnOpen(id) {
  useEffect(() => {
    const timer = setTimeout(() => {
      const el = document.getElementById(id)
      ;(el?.matches?.('input, textarea')
        ? el
        : el?.querySelector?.('input, textarea')
      )?.focus()
    }, 0)
    return () => clearTimeout(timer)
  }, [])
}

/** A modal that edits a copy of one entry and applies it on Apply. */
function EntryModal({ heading, isNew, onApply, onRemove, onClose, children }) {
  return html`<${Modal}
    isOpen=${true}
    onClose=${onClose}
    title=${heading}
    size="medium"
    footer=${html`<${HorizontalLayout} gap="small" justifyContent="flex-end">
      ${
        !isNew &&
        onRemove &&
        html`<${Button}
          type="button"
          size="small"
          color="secondary"
          icon="trash"
          data-remove-entry
          onClick=${onRemove}
          >Remove<//
        >`
      }
      <${Button} type="button" size="small" color="secondary" onClick=${onClose}
        >Cancel<//
      >
      <${Button} type="button" size="small" data-apply-entry onClick=${onApply}
        >${isNew ? 'Add' : 'Apply'}<//
      >
    <//>`}
  >
    <div
      class="entry-fields"
      style=${{ display: 'flex', flexDirection: 'column', gap: '8px' }}
      onKeyDown=${(e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault()
          onApply()
        }
      }}
    >
      ${children}
    </div>
  <//>`
}

/** A plain text field of an entry modal. */
function TextField({
  id,
  label: text,
  hint,
  value,
  onInput,
  widthScale = 'full',
}) {
  return html`<${Input}
    label=${text}
    id=${id}
    size="small"
    widthScale=${widthScale}
    placeholder=${hint}
    value=${value ?? ''}
    onInput=${(e) => onInput(e.target.value)}
  />`
}

/** A select of an entry modal. */
function ChoiceField({
  id,
  label: text,
  options,
  value,
  onChange,
  widthScale = 'normal',
}) {
  return html`<${Select}
    label=${text}
    id=${id}
    size="small"
    widthScale=${widthScale}
    options=${options}
    value=${value}
    onChange=${(e) => onChange(e.target.value)}
  />`
}

function StrikeModal({ entry, level, onApply, onRemove, onClose }) {
  const [row, setRow] = useState(entry)
  const set = (fields) => setRow({ ...row, ...fields })
  useFocusOnOpen('visual-strike-name')
  return html`<${EntryModal}
    heading=${entry.name ? `Strike: ${entry.name}` : 'New Strike'}
    isNew=${!entry.name}
    onApply=${() => onApply(row)}
    onRemove=${onRemove}
    onClose=${onClose}
  >
    <${HorizontalLayout} gap="small" alignItems="end">
      <${ChoiceField}
        id="visual-strike-range"
        label="Range"
        options=${RANGE_OPTIONS}
        value=${row.range}
        onChange=${(range) => set({ range })}
        widthScale="compact"
      />
      <${ChoiceField}
        id="visual-strike-actions"
        label="Actions"
        options=${ACTION_OPTIONS}
        value=${row.actions}
        onChange=${(actions) => set({ actions })}
        widthScale="auto"
      />
    <//>
    <${TextField}
      id="visual-strike-name"
      label="Name"
      hint="jaws"
      value=${row.name}
      onInput=${(name) => set({ name })}
    />
    <${CoreNumberField}
      id="visual-strike-bonus"
      label="Bonus"
      statId="strikeBonus"
      level=${level}
      number=${row.bonus}
      isSigned=${true}
      onChange=${(bonus) => set({ bonus })}
    />
    <${HorizontalLayout} gap="small" alignItems="end">
      <${ChoiceField}
        id="visual-strike-damage-tier"
        label="Damage table"
        options=${DAMAGE_TIER_OPTIONS}
        value=${Number.isInteger(row.damageTier) ? String(row.damageTier) : ''}
        onChange=${(value) => {
          if (value === '') return set({ damageTier: null })
          const tier = Number(value)
          set({
            damageTier: tier,
            damage: withDamageDice(row.damage, strikeDamage(level, tier)),
          })
        }}
      />
      <${TextField}
        id="visual-strike-damage"
        label="Damage"
        hint="1d6+1 piercing"
        value=${row.damage}
        onInput=${(damage) => set({ damage })}
      />
    <//>
    <${TextField}
      id="visual-strike-traits"
      label="Traits"
      hint="agile, finesse"
      value=${formatList(row.traits)}
      onInput=${(text) => set({ traits: parseList(text) })}
    />
  <//>`
}

function AbilityModal({ entry, onApply, onRemove, onClose }) {
  const [row, setRow] = useState(entry)
  const set = (fields) => setRow({ ...row, ...fields })
  useFocusOnOpen('visual-ability-name')
  return html`<${EntryModal}
    heading=${entry.name ? `Ability: ${entry.name}` : 'New Ability'}
    isNew=${!entry.name}
    onApply=${() => onApply(row)}
    onRemove=${onRemove}
    onClose=${onClose}
  >
    <${TextField}
      id="visual-ability-name"
      label="Name"
      value=${row.name}
      onInput=${(name) => set({ name })}
    />
    <${HorizontalLayout} gap="small" alignItems="end">
      <${ChoiceField}
        id="visual-ability-actions"
        label="Actions"
        options=${ABILITY_ACTION_OPTIONS}
        value=${row.actions}
        onChange=${(actions) => set({ actions })}
      />
      <${ChoiceField}
        id="visual-ability-category"
        label="Shown with"
        options=${CATEGORY_OPTIONS}
        value=${row.category}
        onChange=${(category) => set({ category })}
      />
    <//>
    <${TextField}
      id="visual-ability-traits"
      label="Traits"
      value=${formatList(row.traits)}
      onInput=${(text) => set({ traits: parseList(text) })}
    />
    <${Textarea}
      label="Text"
      id="visual-ability-body"
      size="small"
      rows=${4}
      value=${row.body}
      onInput=${(e) => set({ body: e.target.value })}
    />
  <//>`
}

function SpellcastingModal({ entry, level, onApply, onRemove, onClose }) {
  const [row, setRow] = useState(entry)
  const set = (fields) => setRow({ ...row, ...fields })
  useFocusOnOpen('visual-spells-name')
  return html`<${EntryModal}
    heading=${entry.base ? `Spellcasting: ${entry.name}` : 'New Spellcasting'}
    isNew=${!entry.base}
    onApply=${() => onApply(row)}
    onRemove=${onRemove}
    onClose=${onClose}
  >
    <${TextField}
      id="visual-spells-name"
      label="Name"
      hint="divine innate spells"
      value=${row.name}
      onInput=${(name) => set({ name })}
    />
    <${HorizontalLayout} gap="small" alignItems="end">
      <${ChoiceField}
        id="visual-spells-type"
        label="Type"
        options=${CASTING_OPTIONS}
        value=${row.type || 'innate'}
        onChange=${(type) => set({ type })}
      />
      <${TextField}
        id="visual-spells-tradition"
        label="Tradition"
        hint="divine"
        value=${row.tradition}
        onInput=${(tradition) => set({ tradition })}
        widthScale="normal"
      />
    <//>
    <${CoreNumberField}
      id="visual-spells-dc"
      label="DC"
      statId="spellDc"
      level=${level}
      number=${row.dc}
      onChange=${(dc) => set({ dc })}
    />
    <${CoreNumberField}
      id="visual-spells-attack"
      label="Attack"
      statId="spellAttack"
      level=${level}
      number=${row.attack}
      isSigned=${true}
      onChange=${(attack) => set({ attack })}
    />
    <${TextField}
      id="visual-spells-focus"
      label="Focus Points"
      value=${numberText(row.focusPoints)}
      widthScale="compact"
      onInput=${(text) => {
        const value = Number.parseInt(text, 10)
        set({ focusPoints: Number.isFinite(value) ? value : null })
      }}
    />
    <${Textarea}
      label="Spells, one rank a line (3: fireball, haste (x2); 0 is cantrips)"
      id="visual-spells-ranks"
      size="small"
      rows=${3}
      value=${row.ranks}
      onInput=${(e) => set({ ranks: e.target.value })}
    />
  <//>`
}

function SkillModal({ entry, level, onApply, onRemove, onClose }) {
  const [row, setRow] = useState(entry)
  const set = (fields) => setRow({ ...row, ...fields })
  useFocusOnOpen('visual-skill-name')
  return html`<${EntryModal}
    heading=${entry.name ? `Skill: ${entry.name}` : 'New Skill'}
    isNew=${!entry.name}
    onApply=${() => onApply(row)}
    onRemove=${onRemove}
    onClose=${onClose}
  >
    <${TextField}
      id="visual-skill-name"
      label="Skill"
      hint="athletics"
      value=${row.name}
      onInput=${(name) => set({ name })}
    />
    <${CoreNumberField}
      id="visual-skill-value"
      label="Modifier"
      statId="skill"
      level=${level}
      number=${row.value}
      isSigned=${true}
      onChange=${(value) => set({ value })}
    />
  <//>`
}

function AmountModal({ what, hint, entry, level, onApply, onRemove, onClose }) {
  const [row, setRow] = useState(entry)
  const set = (fields) => setRow({ ...row, ...fields })
  useFocusOnOpen('visual-amount-type')
  return html`<${EntryModal}
    heading=${entry.type ? `${what}: ${entry.type}` : `New ${what}`}
    isNew=${!entry.type}
    onApply=${() => onApply(row)}
    onRemove=${onRemove}
    onClose=${onClose}
  >
    <${TextField}
      id="visual-amount-type"
      label="Type"
      hint=${hint}
      value=${row.type}
      onInput=${(type) => set({ type })}
    />
    <${CoreNumberField}
      id="visual-amount-value"
      label="Amount"
      statId="resistance"
      level=${level}
      number=${row.value}
      onChange=${(value) => set({ value })}
    />
    <${TextField}
      id="visual-amount-note"
      label="Note"
      hint="except magical"
      value=${row.note}
      onInput=${(note) => set({ note })}
    />
  <//>`
}

/** Blank entries a modal starts from when it adds one. */
const BLANK = {
  strikes: () => ({
    uid: newUid(),
    name: '',
    range: 'melee',
    actions: '1',
    bonus: core(),
    damage: '',
    damageTier: null,
    traits: [],
  }),
  abilities: (category = 'offensive') => ({
    uid: newUid(),
    name: '',
    actions: '',
    category,
    traits: [],
    body: '',
  }),
  spellcasting: () => ({
    uid: newUid(),
    name: 'Spells',
    tradition: '',
    type: 'innate',
    dc: core(),
    attack: core(),
    focusPoints: null,
    ranks: '',
  }),
  skills: () => ({ uid: newUid(), name: '', value: core() }),
  weaknesses: () => ({ uid: newUid(), type: '', value: core(), note: '' }),
  resistances: () => ({ uid: newUid(), type: '', value: core(), note: '' }),
}

// ---------------------------------------------------------------------------
// The editor
// ---------------------------------------------------------------------------

/** Closes the panel with `id`, docked or floating. */
function closePanel(state, id) {
  if (state.columns?.value?.some((column) => column.id === id)) {
    state.closeColumn(id)
  } else {
    state.closeFloating(id)
  }
}

/** Points the panel at the card a save named, keeping its place. */
function retarget(state, column, name) {
  const target = visualEditorTarget(name)
  const title = visualEditorTitle(name)
  if (state.replaceColumn?.(column.id, target, { title })) return
  state.closeFloating(column.id)
  state.openFloating(target, { title })
}

/**
 * The visual card editor column view.
 *
 * @param {{ column: { id: string, target: { path: string } }, state?: object,
 *   links?: object, find?: typeof findByName }} props - `find` looks spells
 *   up on save; `links` gives the illustration its image actions
 */
export function VisualCardEditor({
  column,
  state = workspace,
  links = linkActions,
  find = findByName,
}) {
  const theme = currentTheme.value
  const originalName = column.target.path
  const [draft, setDraftState] = useState(
    originalName ? null : visualFromCard(blankCard()),
  )
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [asking, setAsking] = useState(null)
  const [picking, setPicking] = useState(false)
  const [droppingImage, setDroppingImage] = useState(false)
  const [building, setBuilding] = useState(false)
  const [importing, setImporting] = useState(false)
  const starting = useStore(startingCard)
  // The open field panel or modal.
  const [open, setOpen] = useState(null)
  // What is being dragged ({ list, group, index }) and where it would drop.
  const dragging = useRef(null)
  const [dropOver, setDropOver] = useState(null)

  // A new-card editor takes a card made from a library creature.
  useEffect(() => {
    if (originalName || !starting) return
    startingCard.value = null
    setDraftState(visualFromCard(starting))
  }, [originalName, starting])

  useEffect(() => {
    if (!originalName) return
    let live = true
    fetchCard(originalName)
      .then((card) => live && setDraftState(visualFromCard(card)))
      .catch((err) => live && setError(err.message))
    return () => {
      live = false
    }
  }, [originalName])

  const setDraft = (next) => setDraftState(next)
  // Changes go through the latest draft, so a panel applied by a click
  // elsewhere never writes over a change made since it opened.
  const latest = useRef(draft)
  latest.current = draft
  const update = (fn) => setDraft(fn(latest.current))
  const patch = (fields) => update((d) => ({ ...d, ...fields }))

  if (!draft) {
    return html`<div class=${editorClass(theme)} data-visual-card-editor>
      <${ErrorPanel} error=${error} />
      ${!error && html`<${Caption}>Loading ${originalName}…<//>`}
    </div>`
  }

  const level = Number.isFinite(draft.level) ? draft.level : 0

  /** Opens the field panel under the slot of `event`. */
  const openField = (event, field, apply, remove) => {
    const rect = event.currentTarget.getBoundingClientRect()
    setOpen({
      type: 'field',
      anchor: { left: rect.left, bottom: rect.bottom },
      field,
      apply,
      remove,
    })
  }
  const close = () => setOpen(null)

  // ---- single values -------------------------------------------------------

  const textSlot = (key, text, hint, { kind = 'text', block = false } = {}) =>
    html`<${Slot}
      empty=${!String(draft[key] ?? '').trim()}
      hint=${setPrompt(text)}
      block=${block}
      data-field=${key}
      onOpen=${(e) =>
        openField(
          e,
          { kind, label: text, hint, value: draft[key] ?? '' },
          (value) => patch({ [key]: value }),
        )}
      >${draft[key]}<//
    >`

  const coreSlot = (key, text, statId, isSigned) => {
    const value = coreValue(draft[key])
    return html`<${Slot}
      empty=${value === null}
      hint=${setPrompt(text)}
      data-field=${key}
      onOpen=${(e) =>
        openField(
          e,
          {
            kind: 'core',
            label: text,
            value: draft[key],
            statId,
            level,
            isSigned,
          },
          (number) => patch({ [key]: number }),
        )}
      >${numberText(value, isSigned)}<//
    >`
  }

  // ---- lists ---------------------------------------------------------------

  /**
   * Drop handlers for a spot in `list` (within `group`): entry `index`, or
   * `END` for the list's blank slot, which moves the entry to the end.
   */
  const dropProps = (list, index, group = list) => ({
    'data-drop-over':
      dropOver?.list === list && dropOver?.index === index ? '' : undefined,
    onDragOver: (e) => {
      const from = dragging.current
      if (!from || from.list !== list || from.group !== group) return
      e.preventDefault()
      if (dropOver?.list !== list || dropOver?.index !== index) {
        setDropOver({ list, index })
      }
    },
    onDragLeave: () => setDropOver(null),
    onDrop: (e) => {
      const from = dragging.current
      dragging.current = null
      setDropOver(null)
      if (!from || from.list !== list || from.group !== group) return
      e.preventDefault()
      update((d) => {
        const to = index === END ? (d[list] ?? []).length : index
        return { ...d, [list]: moveItem(d[list], from.index, to) }
      })
    },
  })

  /** Drag-and-drop handlers for entry `index` of `list` (within `group`). */
  const dragProps = (list, index, group = list) => ({
    ...dropProps(list, index, group),
    draggable: 'true',
    'data-dragging':
      dragging.current?.list === list && dragging.current?.index === index
        ? ''
        : undefined,
    onDragStart: (e) => {
      dragging.current = { list, group, index }
      e.dataTransfer?.setData?.('text/plain', String(index))
      if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
    },
    onDragEnd: () => {
      dragging.current = null
      setDropOver(null)
    },
  })

  /** A list of plain strings: one slot each, then a blank slot to add one. */
  const stringList = (key, text, hint) => {
    const items = draft[key] ?? []
    const edit = (index) => (e) =>
      openField(
        e,
        {
          kind: 'text',
          label: text,
          hint,
          value: index === null ? '' : items[index],
        },
        (value) =>
          update((d) => {
            const list = (d[key] ?? []).slice()
            const typed = String(value ?? '').trim()
            if (index === null) {
              if (typed) list.push(typed)
            } else if (typed) list[index] = typed
            else list.splice(index, 1)
            return { ...d, [key]: list }
          }),
        index === null
          ? undefined
          : () => {
              close()
              update((d) => ({
                ...d,
                [key]: (d[key] ?? []).filter((_, i) => i !== index),
              }))
            },
      )
    return [
      ...joined(
        items.map(
          (item, index) =>
            html`<${Slot}
              key=${`${key}-${index}-${item}`}
              data-entry=${`${key}:${index}`}
              onOpen=${edit(index)}
              ...${dragProps(key, index)}
              >${item}<//
            >`,
        ),
      ),
      items.length ? ' ' : '',
      html`<${Slot}
        empty=${true}
        hint=${addPrompt(text)}
        data-add=${key}
        onOpen=${edit(null)}
        ...${dropProps(key, END)}
      />`,
    ]
  }

  /** A list whose entries open a modal. */
  const modalList = (key, items, render, prompt, { group, blank } = {}) => {
    const entries = items.map(
      ({ entry, index }) =>
        html`<${Slot}
          key=${entry.uid}
          data-entry=${`${key}:${index}`}
          onOpen=${() => setOpen({ type: 'modal', list: key, index })}
          ...${dragProps(key, index, group)}
          >${render(entry)}<//
        >`,
    )
    return {
      entries,
      add: html`<${Slot}
        empty=${true}
        hint=${prompt}
        data-add=${group ? `${key}:${group}` : key}
        onOpen=${() => setOpen({ type: 'modal', list: key, index: null, blank })}
        ...${dropProps(key, END, group)}
      />`,
    }
  }

  const indexed = (key, filter = () => true) =>
    (draft[key] ?? [])
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry }) => filter(entry))

  const skills = modalList(
    'skills',
    indexed('skills'),
    (skill) =>
      `${skill.name} ${numberText(coreValue(skill.value), true)}`.trim(),
    addPrompt('skill'),
  )
  const weaknesses = modalList(
    'weaknesses',
    indexed('weaknesses'),
    amountText,
    addPrompt('weakness'),
  )
  const resistances = modalList(
    'resistances',
    indexed('resistances'),
    amountText,
    addPrompt('resistance'),
  )
  const strikes = modalList(
    'strikes',
    indexed('strikes'),
    (strike) => [
      label(strike.range === 'ranged' ? 'Ranged' : 'Melee'),
      ' ',
      ...strikeText(strike),
    ],
    addPrompt('strike'),
  )
  const spellcasting = modalList(
    'spellcasting',
    indexed('spellcasting'),
    spellcastingText,
    addPrompt('spellcasting'),
  )
  const abilities = (category) =>
    modalList(
      'abilities',
      indexed('abilities', (a) => (a.category ?? 'offensive') === category),
      (ability) => [
        label(ability.name),
        ability.actions
          ? [' ', html`<${ActionGlyph} actions=${ability.actions} />`]
          : '',
        ability.traits?.length ? ` (${ability.traits.join(', ')})` : '',
        ability.body ? ` ${ability.body}` : '',
      ],
      ABILITY_SECTIONS[category],
      { group: category, blank: category },
    )

  const abilityLines = (category) => {
    const list = abilities(category)
    return html`${list.entries.map(
        (entry) => html`<p class="line ability">${entry}</p>`,
      )}
      <p class="line">${list.add}</p>`
  }

  // ---- the open modal ------------------------------------------------------

  const applyEntry = (list, index) => (row) => {
    close()
    update((d) => {
      const rows = (d[list] ?? []).slice()
      if (index === null) rows.push(row)
      else rows[index] = row
      return { ...d, [list]: rows }
    })
  }
  const removeEntry = (list, index) => () => {
    close()
    update((d) => ({
      ...d,
      [list]: (d[list] ?? []).filter((_, i) => i !== index),
    }))
  }

  const modal = (() => {
    if (open?.type !== 'modal') return null
    const { list, index } = open
    const entry = index === null ? BLANK[list](open.blank) : draft[list][index]
    const props = {
      key: `${list}-${index}-${entry.uid}`,
      entry,
      level,
      onApply: applyEntry(list, index),
      onRemove: index === null ? undefined : removeEntry(list, index),
      onClose: close,
    }
    if (list === 'strikes') return html`<${StrikeModal} ...${props} />`
    if (list === 'abilities') return html`<${AbilityModal} ...${props} />`
    if (list === 'spellcasting')
      return html`<${SpellcastingModal} ...${props} />`
    if (list === 'skills') return html`<${SkillModal} ...${props} />`
    if (list === 'weaknesses')
      return html`<${AmountModal}
        what="Weakness"
        hint="cold iron"
        ...${props}
      />`
    return html`<${AmountModal} what="Resistance" hint="fire" ...${props} />`
  })()

  // ---- saving --------------------------------------------------------------

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      const card = await withSpellIds(cardFromVisual(draft), find)
      const saved = await saveCard(card, originalName)
      setDraftState(visualFromCard(saved))
      if (saved.name !== originalName) retarget(state, column, saved.name)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    setAsking(null)
    setError(null)
    try {
      await deleteCard(originalName)
      closePanel(state, column.id)
    } catch (err) {
      setError(err.message)
    }
  }

  // ---- the card ------------------------------------------------------------

  const illustration = cardImageSrc(draft.illustration)
  // The library image the illustration is, if it is one: card art and web
  // addresses have no image actions.
  const illustrationPath =
    draft.illustration && !draft.illustration.startsWith(CARD_ART_PREFIX)
      ? campaignImagePath(draft.illustration)
      : null
  const illustrationItems = [
    {
      id: 'change-illustration',
      label: 'Change Illustration',
      icon: 'image',
      run: () => setPicking(true),
    },
    {
      id: 'remove-illustration',
      label: 'Remove Illustration',
      icon: 'trash',
      run: () => patch({ illustration: '' }),
    },
  ]
  // The illustration takes an image dropped on it, empty or set.
  const illustrationDrop = {
    ondragover: (event) => {
      if (!isImageDrag(event)) return
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
      if (!droppingImage) setDroppingImage(true)
    },
    ondragleave: (event) => {
      if (event.currentTarget.contains(event.relatedTarget)) return
      setDroppingImage(false)
    },
    ondrop: (event) => {
      setDroppingImage(false)
      if (!isImageDrag(event)) return
      event.preventDefault()
      const image = readImageDrag(event)
      endImageDrag()
      if (image) patch({ illustration: image.path })
    },
  }
  const illustrationArea = html`<div
    class="illustration-area"
    data-field="illustration"
    data-dropping=${droppingImage ? '' : undefined}
    ...${illustrationDrop}
  >
    ${
      !illustration
        ? html`<${Slot}
            empty=${true}
            hint=${setPrompt('Illustration')}
            block=${true}
            onOpen=${() => setPicking(true)}
          />`
        : illustrationPath
          ? html`<${ImageActionsImg}
              class="illustration"
              path=${illustrationPath}
              src=${illustration}
              label=${illustrationPath.split('/').pop()}
              links=${links}
              extraMenuItems=${illustrationItems}
            />`
          : html`<img
              class="illustration"
              src=${illustration}
              alt=""
              onClick=${() => setPicking(true)}
              onContextMenu=${(event) => {
                event.preventDefault()
                showContextMenu({
                  x: event.clientX,
                  y: event.clientY,
                  items: illustrationItems,
                })
              }}
            />`
    }
  </div>`
  const card = html`<article
    class=${`card ${statBlockClass(theme, { size: 'normal' })}`}
    data-visual-card
    aria-label=${draft.name || 'New homebrew'}
  >
    <div class="heading">
      <span>${textSlot('name', 'Name', 'name')}</span>
      <span>
        ${textSlot('class', 'Class', 'for characters: cleric')}${' '}
        <${Slot}
          empty=${!Number.isFinite(draft.level)}
          hint=${setPrompt('Level')}
          data-field="level"
          onOpen=${(e) =>
            openField(
              e,
              { kind: 'number', label: 'Level', value: draft.level },
              (value) => update((d) => setLevel(d, value)),
            )}
          >${draft.class ? '' : 'Creature '}${numberText(draft.level)}<//
        >
      </span>
    </div>
    <div class="traits" data-traits>
      <${Slot}
        empty=${!draft.rarity || draft.rarity === 'common'}
        hint=${setPrompt('Rarity')}
        data-field="rarity"
        onOpen=${(e) =>
          openField(
            e,
            {
              kind: 'select',
              label: 'Rarity',
              value: draft.rarity || 'common',
              options: RARITY_OPTIONS,
            },
            (rarity) => {
              close()
              patch({ rarity })
            },
          )}
        >${draft.rarity}<//
      >${' '}
      <${Slot}
        data-field="size"
        onOpen=${(e) =>
          openField(
            e,
            {
              kind: 'select',
              label: 'Size',
              value: draft.size || 'med',
              options: SIZE_OPTIONS,
            },
            (size) => {
              close()
              patch({ size })
            },
          )}
        >${SIZES[draft.size] ?? draft.size}<//
      >${', '} ${stringList('traits', 'Trait', 'undead')}
    </div>
    ${illustrationArea}
    <p class="line" data-stat="Perception">
      ${label('Perception')}
      ${coreSlot('perception', 'Perception', 'perception', true)}${'; '}
      ${stringList('senses', 'Sense', 'darkvision')}${'; '}
      ${textSlot('perceptionNote', 'Perception note', 'perception note')}
    </p>
    <p class="line" data-stat="Languages">
      ${label('Languages')}
      ${stringList('languages', 'Language', 'Common')}${'; '}
      ${textSlot('languageNote', 'Language note', 'language note')}
    </p>
    <p class="line" data-stat="Skills">
      ${label('Skills')}
      ${joined(skills.entries)}${skills.entries.length ? ' ' : ''}${skills.add}
    </p>
    <p class="line" data-stat="Attributes">
      ${joined(
        ATTRIBUTES.map((key) => {
          const name = key[0].toUpperCase() + key.slice(1)
          return [label(name), ' ', coreSlot(key, name, key, true)]
        }),
      ).flat()}
    </p>
    <p class="line" data-stat="Items">
      ${label('Items')} ${stringList('items', 'Item', 'shortbow')}
    </p>
    ${abilityLines('interaction')}
    <hr />
    <p class="line" data-stat="Defenses">
      ${label('AC')}
      ${coreSlot('ac', 'AC', 'ac', false)}${' ('}${textSlot('acNote', 'AC note', 'ac note')}${'); '}
      ${joined(
        Object.entries(SAVES).map(([key, name]) => [
          label(name),
          ' ',
          coreSlot(key, name, key, true),
        ]),
      ).flat()}${'; '}
      ${textSlot('saveNote', 'Save note', '+1 status to all saves vs. magic')}
    </p>
    <p class="line" data-stat="HP">
      ${label('HP')} ${coreSlot('hp', 'HP', 'hp', false)}${', '}
      ${textSlot('hpNote', 'HP note', 'negative healing')}${'; '}
      ${label('Immunities')}
      ${stringList('immunities', 'Immunity', 'death effects')}${'; '}
      ${label('Weaknesses')}
      ${joined(weaknesses.entries)}${weaknesses.entries.length ? ' ' : ''}${weaknesses.add}${'; '}
      ${label('Resistances')}
      ${joined(resistances.entries)}${resistances.entries.length ? ' ' : ''}${resistances.add}
    </p>
    ${abilityLines('defensive')}
    <hr />
    <p class="line" data-stat="Speed">
      ${label('Speed')} ${stringList('speeds', 'Speed', '25 feet')}${'; '}
      ${textSlot('speedNote', 'Speed note', 'speed note')}
    </p>
    ${strikes.entries.map((entry) => html`<p class="line">${entry}</p>`)}
    <p class="line">${strikes.add}</p>
    ${spellcasting.entries.map((entry) => html`<p class="line">${entry}</p>`)}
    <p class="line">${spellcasting.add}</p>
    ${abilityLines('offensive')}
    <p class="line" data-stat="Feats">
      ${label('Feats')} ${stringList('feats', 'Feat', 'Power Attack')}
    </p>
    <hr />
    <${Slot}
      empty=${!String(draft.body ?? '').trim()}
      hint=${setPrompt('Description')}
      block=${true}
      data-field="body"
      onOpen=${(e) =>
        openField(
          e,
          { kind: 'textarea', label: 'Description', value: draft.body },
          (body) => patch({ body }),
        )}
      ><${EntryText}
        text=${draft.body}
        fontSize=${theme.typography.fontSize.medium}
    /><//>
  </article>`

  const panel =
    open?.type === 'field' &&
    html`<${FieldPanel}
      key=${`${open.field.label}-${open.anchor.left}-${open.anchor.bottom}`}
      anchor=${open.anchor}
      field=${open.field}
      onApply=${(value) => {
        close()
        open.apply(value)
      }}
      onCancel=${close}
      onRemove=${open.remove}
    />`

  return html`<div
    class=${editorClass(theme)}
    data-visual-card-editor=${originalName}
  >
    <${HeaderActions} label="Homebrew editor actions">
      <${PanelMenuButton}
        label="homebrew editor actions"
        items=${[
          {
            id: 'build-tables',
            label: 'Build from Tables',
            icon: 'dice-5',
            run: () => setBuilding(true),
          },
          {
            id: 'reroll-all',
            label: 'Reroll',
            icon: 'refresh',
            run: () => update((d) => rerollAll(d)),
          },
          {
            id: 'import-pathbuilder',
            label: 'Import from Pathbuilder',
            icon: 'user',
            run: () => setImporting(true),
          },
        ]}
        data-editor-menu
      />
    <//>
    ${card}
    <${ErrorPanel} error=${error} />
    <${PanelActions} label="Save or delete">
      ${
        originalName &&
        html`<${Button}
          type="button"
          size="small"
          color="secondary"
          icon="trash"
          onClick=${() => setAsking('delete')}
          >Delete<//
        >`
      }
      <${Button}
        type="button"
        size="small"
        icon="save"
        loading=${saving}
        disabled=${!String(draft.name ?? '').trim()}
        onClick=${save}
        >Save<//
      >
    <//>
    ${panel} ${modal}
    ${
      building &&
      html`<${BuildFromTables}
        draft=${draft}
        onClose=${() => setBuilding(false)}
        onConfirm=${(build) => {
          setBuilding(false)
          update((d) => applyBuild(d, build))
        }}
      />`
    }
    ${
      importing &&
      html`<${PathbuilderImport}
        onClose=${() => setImporting(false)}
        onUse=${(imported) => {
          setImporting(false)
          // The character replaces the draft; the description and pictures
          // stay, and nothing is saved before Save.
          update((d) =>
            visualFromCard({
              ...imported,
              ...(d.body ? { body: d.body } : {}),
              ...(d.illustration ? { illustration: d.illustration } : {}),
              ...(d.base?.fullFrameImage
                ? { fullFrameImage: d.base.fullFrameImage }
                : {}),
              ...(d.base?.basedOn ? { basedOn: d.base.basedOn } : {}),
            }),
          )
        }}
      />`
    }
    ${
      picking &&
      html`<${ImagePickerModal}
        title="Set Illustration"
        state=${state}
        onClose=${() => setPicking(false)}
        onPick=${(image) => {
          setPicking(false)
          patch({ illustration: image.path })
        }}
      />`
    }
    ${
      asking &&
      html`<${Modal}
        isOpen=${true}
        onClose=${() => setAsking(null)}
        title=${`Delete ${originalName}?`}
        size="small"
        footer=${html`<${HorizontalLayout}
          gap="small"
          justifyContent="flex-end"
        >
          <${Button}
            type="button"
            size="small"
            color="secondary"
            onClick=${() => setAsking(null)}
            >Keep Editing<//
          >
          <${Button}
            type="button"
            size="small"
            data-confirm=${asking}
            onClick=${remove}
            >Delete Homebrew<//
          >
        <//>`}
      >
        <${Caption}>Links to this homebrew in documents will find nothing.<//>
      <//>`
    }
  </div>`
}
