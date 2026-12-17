// A card's fields, a section at a time: the card edits in place, and
// double-clicking a section of its stat block opens that section's fields
// where it sits (see editable-card.mjs). Numbers and lists are typed as a
// stat block writes them (`Athletics +9, Stealth +7`, `25 feet, fly 40
// feet`); strikes, abilities and spellcasting have a row each. See
// docs/cards.md.
import { html } from 'htm/preact'
import { createContext } from 'preact'
import { useContext, useEffect, useState } from 'preact/hooks'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { Textarea } from '../../custom-ui/io/textarea.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { Caption, H3, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { blankCard } from '../../shared/card-format.mjs'
import {
  ACTIONS,
  ACTION_CHOICES,
  ATTRIBUTES,
  SAVES,
  SIZES,
} from '../../shared/rules-format.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { fetchImageLibrary } from '../images/image-library.mjs'
import { ResultItem, ResultList } from '../result-list.mjs'
import { CARD_ART_PREFIX, fetchCardIllustrations } from './card-api.mjs'
import {
  blankAbility,
  blankSpellcasting,
  blankStrike,
  cardFromDraft,
  draftFromCard,
} from './card-draft.mjs'

export { blankCard, cardFromDraft, draftFromCard }

/** What every field id of one card's open section starts with. */
export const FieldPrefix = createContext('card-edit')

/**
 * The card a library entry makes: the entry's fields without its library id,
 * kind, source and old names, with `basedOn` naming the entry.
 */
export function cardFromEntry(entry) {
  const {
    id,
    kind: _kind,
    source: _source,
    aliases: _aliases,
    ...rest
  } = JSON.parse(JSON.stringify(entry))
  return { ...rest, basedOn: id }
}

/**
 * The sections of a card that edit on their own, in stat block order, with
 * the label their menu item uses.
 */
export const CARD_SECTIONS = [
  ['heading', 'Name and traits'],
  ['senses', 'Perception, skills and items'],
  ['defenses', 'Defenses and HP'],
  ['speed', 'Speed'],
  ['strikes', 'Strikes'],
  ['spellcasting', 'Spellcasting'],
  ['abilities', 'Abilities'],
  ['feats', 'Feats'],
  ['body', 'Description'],
]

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

/** A small text field bound to `draft[key]`. */
function Field({
  draft,
  patch,
  name,
  label,
  id = name,
  widthScale = 'full',
  placeholder,
}) {
  const prefix = useContext(FieldPrefix)
  return html`<${Input}
    label=${label}
    id=${`${prefix}-${id}`}
    size="small"
    widthScale=${widthScale}
    placeholder=${placeholder}
    value=${draft[name] ?? ''}
    onInput=${(e) => patch({ [name]: e.target.value })}
  />`
}

/** Move up, move down and remove buttons for row `index` of `count`. */
function RowButtons({ index, count, what, onMove, onRemove }) {
  return html`
    <${Button}
      type="button"
      size="small"
      color="secondary"
      icon="up-arrow"
      title="Move up"
      aria-label="Move up"
      disabled=${index === 0}
      onClick=${() => onMove(-1)}
    />
    <${Button}
      type="button"
      size="small"
      color="secondary"
      icon="down-arrow"
      title="Move down"
      aria-label="Move down"
      disabled=${index === count - 1}
      onClick=${() => onMove(1)}
    />
    <${Button}
      type="button"
      size="small"
      color="secondary"
      icon="trash"
      title=${`Remove ${what}`}
      aria-label=${`Remove ${what}`}
      onClick=${onRemove}
    />
  `
}

/**
 * A list of rows (strikes, abilities, spellcasting) with a heading, an Add
 * button, and move and remove buttons on each row.
 */
function Rows({ title, what, rows, setRows, blank, render, data }) {
  const move = (index, by) => {
    const next = rows.slice()
    const [row] = next.splice(index, 1)
    next.splice(index + by, 0, row)
    setRows(next)
  }
  return html`<${H3} style=${{ margin: 0 }}>${title}<//>
    ${rows.length === 0 && html`<${Caption}>None yet.<//>`}
    <ol class="rows" data-rows=${data}>
      ${rows.map(
        (row, index) =>
          html`<li class="row" key=${index} data-row=${index}>
            ${render({
              row,
              index,
              set: (fields) =>
                setRows(
                  rows.map((r, i) => (i === index ? { ...r, ...fields } : r)),
                ),
              buttons: html`<${RowButtons}
                index=${index}
                count=${rows.length}
                what=${what}
                onMove=${(by) => move(index, by)}
                onRemove=${() => setRows(rows.filter((_, i) => i !== index))}
              />`,
            })}
          </li>`,
      )}
    </ol>
    <div>
      <${Button}
        type="button"
        size="small"
        color="secondary"
        icon="plus"
        data-add=${data}
        onClick=${() => setRows([...rows, blank()])}
        >Add ${what}<//
      >
    </div>`
}

/** A strike row's fields. */
function StrikeRow({ row, index, set, buttons }) {
  const prefix = useContext(FieldPrefix)
  const id = (key) => `${prefix}-strike-${index}-${key}`
  return html`
    <${HorizontalLayout} gap="small" alignItems="end">
      <${Select}
        label="Range"
        id=${id('range')}
        size="small"
        widthScale="compact"
        options=${RANGE_OPTIONS}
        value=${row.range}
        onChange=${(e) => set({ range: e.target.value })}
      />
      <${Select}
        label="Actions"
        id=${id('actions')}
        size="small"
        widthScale="compact"
        options=${ACTION_OPTIONS}
        value=${row.actions}
        onChange=${(e) => set({ actions: e.target.value })}
      />
      ${buttons}
    <//>
    <${HorizontalLayout} gap="small" alignItems="end">
      <${Input}
        label="Name"
        id=${id('name')}
        size="small"
        widthScale="full"
        placeholder="jaws"
        value=${row.name}
        onInput=${(e) => set({ name: e.target.value })}
      />
      <${Input}
        label="Bonus"
        id=${id('bonus')}
        size="small"
        widthScale="compact"
        placeholder="+9"
        value=${row.bonus}
        onInput=${(e) => set({ bonus: e.target.value })}
      />
    <//>
    <${Input}
      label="Damage"
      id=${id('damage')}
      size="small"
      widthScale="full"
      placeholder="1d6+1 piercing"
      value=${row.damage}
      onInput=${(e) => set({ damage: e.target.value })}
    />
    <${Input}
      label="Traits"
      id=${id('traits')}
      size="small"
      widthScale="full"
      placeholder="agile, finesse"
      value=${row.traits}
      onInput=${(e) => set({ traits: e.target.value })}
    />
  `
}

/** An ability row's fields. */
function AbilityRow({ row, index, set, buttons }) {
  const prefix = useContext(FieldPrefix)
  const id = (key) => `${prefix}-ability-${index}-${key}`
  return html`
    <${HorizontalLayout} gap="small" alignItems="end">
      <${Input}
        label="Name"
        id=${id('name')}
        size="small"
        widthScale="full"
        value=${row.name}
        onInput=${(e) => set({ name: e.target.value })}
      />
      ${buttons}
    <//>
    <${HorizontalLayout} gap="small" alignItems="end">
      <${Select}
        label="Actions"
        id=${id('actions')}
        size="small"
        widthScale="normal"
        options=${ABILITY_ACTION_OPTIONS}
        value=${row.actions}
        onChange=${(e) => set({ actions: e.target.value })}
      />
      <${Select}
        label="Shown with"
        id=${id('category')}
        size="small"
        widthScale="normal"
        options=${CATEGORY_OPTIONS}
        value=${row.category}
        onChange=${(e) => set({ category: e.target.value })}
      />
    <//>
    <${Input}
      label="Traits"
      id=${id('traits')}
      size="small"
      widthScale="full"
      value=${row.traits}
      onInput=${(e) => set({ traits: e.target.value })}
    />
    <${Textarea}
      label="Text"
      id=${id('body')}
      size="small"
      rows=${3}
      value=${row.body}
      onInput=${(e) => set({ body: e.target.value })}
    />
  `
}

/** A spellcasting group's fields. */
function SpellcastingRow({ row, index, set, buttons }) {
  const prefix = useContext(FieldPrefix)
  const id = (key) => `${prefix}-spells-${index}-${key}`
  const small = (key, label, placeholder) =>
    html`<${Input}
      label=${label}
      id=${id(key)}
      size="small"
      widthScale="compact"
      placeholder=${placeholder}
      value=${row[key]}
      onInput=${(e) => set({ [key]: e.target.value })}
    />`
  return html`
    <${HorizontalLayout} gap="small" alignItems="end">
      <${Input}
        label="Name"
        id=${id('name')}
        size="small"
        widthScale="full"
        placeholder="Divine Innate Spells"
        value=${row.name}
        onInput=${(e) => set({ name: e.target.value })}
      />
      ${buttons}
    <//>
    <${HorizontalLayout} gap="small" alignItems="end">
      <${Select}
        label="Type"
        id=${id('type')}
        size="small"
        widthScale="normal"
        options=${CASTING_OPTIONS}
        value=${row.type || 'innate'}
        onChange=${(e) => set({ type: e.target.value })}
      />
      ${small('tradition', 'Tradition', 'divine')} ${small('dc', 'DC', '17')}
      ${small('attack', 'Attack', '+9')}
      ${small('focusPoints', 'Focus Points', '')}
    <//>
    <${Textarea}
      label="Spells, one rank a line (3: fireball, haste (x2); 0 is cantrips)"
      id=${id('ranks')}
      size="small"
      rows=${3}
      value=${row.ranks}
      onInput=${(e) => set({ ranks: e.target.value })}
    />
  `
}

/**
 * A modal listing the campaign's card illustrations and image library to
 * pick a card's picture from.
 */
export function IllustrationPicker({ onPick, onClose }) {
  const [paths, setPaths] = useState(null)
  const [error, setError] = useState(null)
  const [text, setText] = useState('')
  useEffect(() => {
    Promise.all([
      fetchCardIllustrations().catch(() => []),
      fetchImageLibrary().catch(() => []),
    ])
      .then(([art, images]) =>
        setPaths([
          ...art.map((path) => `${CARD_ART_PREFIX}${path}`),
          ...images.map((image) => image.path),
        ]),
      )
      .catch((err) => setError(err.message))
  }, [])
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = (paths ?? []).filter((path) =>
    words.every((word) => path.toLowerCase().includes(word)),
  )
  return html`<${Modal}
    isOpen=${true}
    onClose=${onClose}
    title="Pick an illustration"
    size="medium"
  >
    <div data-illustration-picker>
      <${Input}
        label="Filter pictures"
        id="card-illustration-filter"
        size="small"
        widthScale="full"
        value=${text}
        onInput=${(e) => setText(e.target.value)}
      />
      <${ErrorPanel} error=${error} />
      ${paths === null && !error && html`<${Caption}>Loading pictures…<//>`}
      ${
        paths?.length === 0 &&
        html`<${Caption}>The campaign has no pictures yet.<//>`
      }
      ${
        shown.length > 0 &&
        html`<${ResultList} label="Pictures" rows=${8}>
          ${shown.map(
            (path) =>
              html`<${ResultItem}
                key=${path}
                data-picture=${path}
                onClick=${() => onPick(path)}
                >${path}<//
              >`,
          )}
        <//>`
      }
    </div>
  <//>`
}

/**
 * The fields of one section of a card.
 *
 * @param {{ section: string, draft: object, patch: (fields: object) => void,
 *   onPickPicture?: () => void }} props
 */
export function SectionFields({ section, draft, patch, onPickPicture }) {
  const field = (name, label, more = {}) =>
    html`<${Field}
      draft=${draft}
      patch=${patch}
      name=${name}
      label=${label}
      ...${more}
    />`
  const number = (name, label) => field(name, label, { widthScale: 'compact' })
  const rows = (key) => (list) => patch({ [key]: list })
  const prefix = useContext(FieldPrefix)
  switch (section) {
    case 'heading':
      return html`
        <${HorizontalLayout} gap="small" alignItems="end">
          ${field('name', 'Name')} ${number('level', 'Level')}
          <${Select}
            label="Size"
            id=${`${prefix}-size`}
            size="small"
            widthScale="compact"
            options=${SIZE_OPTIONS}
            value=${draft.size}
            onChange=${(e) => patch({ size: e.target.value })}
          />
        <//>
        <${HorizontalLayout} gap="small" alignItems="end">
          ${field('class', 'Class', { widthScale: 'normal', placeholder: 'for characters: Cleric' })}
          ${field('traits', 'Traits', { placeholder: 'undead, zombie' })}
        <//>
        <${Input}
          label="Illustration"
          id=${`${prefix}-illustration`}
          size="small"
          widthScale="full"
          value=${draft.illustration}
          onInput=${(e) => patch({ illustration: e.target.value })}
          buttonProps=${{
            icon: 'image',
            title: 'Pick a picture',
            onClick: onPickPicture,
          }}
        />
      `
    case 'senses':
      return html`
        <${HorizontalLayout} gap="small" alignItems="end">
          ${number('perception', 'Perception')}
          ${field('senses', 'Senses', { placeholder: 'darkvision, scent (imprecise) 30 feet' })}
        <//>
        ${field('perceptionNote', 'Perception note')}
        ${field('languages', 'Languages', { placeholder: 'Common, Necril' })}
        ${field('languageNote', 'Language note')}
        ${field('skills', 'Skills', { placeholder: 'Athletics +9, Stealth +7' })}
        <div class="numbers" data-attributes>
          ${ATTRIBUTES.map((key) => number(key, key[0].toUpperCase() + key.slice(1)))}
        </div>
        ${field('items', 'Items', { placeholder: 'shortbow, arrows (20)' })}
      `
    case 'defenses':
      return html`
        <div class="numbers" data-defenses>
          ${number('ac', 'AC')}
          ${Object.entries(SAVES).map(([key, label]) => number(key, label))}
          ${number('hp', 'HP')}
        </div>
        ${field('acNote', 'AC note')}
        ${field('saveNote', 'Save note', { placeholder: '+1 status to all saves vs. magic' })}
        ${field('hpNote', 'HP note', { placeholder: 'negative healing' })}
        ${field('immunities', 'Immunities', { placeholder: 'death effects, disease' })}
        ${field('weaknesses', 'Weaknesses', { placeholder: 'cold iron 5' })}
        ${field('resistances', 'Resistances', { placeholder: 'fire 10 (except magical)' })}
      `
    case 'speed':
      return html`
        ${field('speeds', 'Speed', { placeholder: '25 feet, fly 40 feet' })}
        ${field('speedNote', 'Speed note')}
      `
    case 'strikes':
      return html`<${Rows}
        title="Strikes"
        what="strike"
        data="strikes"
        rows=${draft.strikes}
        setRows=${rows('strikes')}
        blank=${blankStrike}
        render=${(props) => html`<${StrikeRow} ...${props} />`}
      />`
    case 'abilities':
      return html`<${Rows}
        title="Abilities"
        what="ability"
        data="abilities"
        rows=${draft.abilities}
        setRows=${rows('abilities')}
        blank=${blankAbility}
        render=${(props) => html`<${AbilityRow} ...${props} />`}
      />`
    case 'spellcasting':
      return html`<${Rows}
        title="Spellcasting"
        what="spellcasting"
        data="spellcasting"
        rows=${draft.spellcasting}
        setRows=${rows('spellcasting')}
        blank=${blankSpellcasting}
        render=${(props) => html`<${SpellcastingRow} ...${props} />`}
      />`
    case 'feats':
      return field('feats', 'Feats', {
        placeholder: 'for characters: Power Attack',
      })
    case 'body':
      return html`<${Textarea}
        label="Description"
        id=${`${prefix}-description`}
        size="small"
        rows=${5}
        value=${draft.body}
        onInput=${(e) => patch({ body: e.target.value })}
      />`
    default:
      return null
  }
}
