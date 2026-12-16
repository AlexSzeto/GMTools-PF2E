// The card editor column: a draft of one reference card (or a new one) with
// its fields and a live stat block beside them. Numbers and lists are typed
// as a stat block writes them (`Athletics +9, Stealth +7`, `25 feet, fly 40
// feet`); strikes, abilities and spellcasting have a row each. Save, rename
// and delete go to the card library; nothing is saved before Save. See
// docs/cards.md.
import { html } from 'htm/preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { Textarea } from '../../custom-ui/io/textarea.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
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
import { findByName } from '../rules/rules-api.mjs'
import { PanelActions } from '../workspace/panel-actions.mjs'
import { createStore, useStore } from '../workspace/store.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import {
  CARD_ART_PREFIX,
  deleteCard,
  fetchCard,
  fetchCardIllustrations,
  saveCard,
} from './card-api.mjs'
import {
  blankAbility,
  blankSpellcasting,
  blankStrike,
  cardFromDraft,
  draftFromCard,
  withSpellIds,
} from './card-draft.mjs'
import { StatBlock } from './stat-block.mjs'

export { blankCard, cardFromDraft, draftFromCard }

/** The column kind of the editor. Its path is the card's name, empty for a new card. */
export const CARD_EDITOR_KIND = 'card-editor'

/** The editor's target for a card, or a new card when `name` is empty. */
export function cardEditorTarget(name = '') {
  return { kind: CARD_EDITOR_KIND, path: name }
}

/** The editor's title for a card. */
export function cardEditorTitle(name) {
  return name ? `Edit ${name}` : 'New card'
}

/**
 * A card the new-card editor starts from: set by `openCardEditorWith`, taken
 * by the editor when it opens (or at once, when it is already open).
 */
export const startingCard = createStore(null)

/**
 * Opens the new-card editor filled in from `card` (a library creature made
 * into a card), or puts `card` into the new-card editor already open.
 */
export function openCardEditorWith(state, card) {
  startingCard.value = card
  return openCardEditor(state)
}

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
 * Opens the editor for a card (or a new card) in a column beside, or
 * focuses it where it is.
 */
export function openCardEditor(state, name = '') {
  return state.openColumn(cardEditorTarget(name), {
    placement: 'beside',
    title: cardEditorTitle(name),
  })
}

const ACTION_OPTIONS = ACTION_CHOICES.map((action) => ({
  label: `${ACTIONS[action].glyph} ${ACTIONS[action].label}`,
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

function editorClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 100%;
    container-type: inline-size;
    & .layout {
      display: grid;
      grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
      gap: ${theme.spacing.large.gap};
      align-items: start;
    }
    @container (max-width: 640px) {
      & .layout {
        grid-template-columns: minmax(0, 1fr);
      }
    }
    & .fields,
    & .rows {
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.small.gap};
    }
    & .rows {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    & .numbers {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(72px, 1fr));
      gap: ${theme.spacing.small.gap};
    }
    & .row {
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.small.gap};
      padding: ${theme.spacing.small.padding};
      border: 1px ${theme.border.style} ${theme.colors.border.secondary};
      border-radius: ${theme.border.radius.small};
    }
    & .preview {
      position: sticky;
      top: 0;
      padding: ${theme.spacing.medium.padding};
      border: 1px ${theme.border.style} ${theme.colors.border.secondary};
      border-radius: ${theme.border.radius.small};
      background: ${theme.colors.background.secondary};
    }
  `
}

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
  return html`<${Input}
    label=${label}
    id=${`card-editor-${id}`}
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
  const id = (key) => `card-strike-${index}-${key}`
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
  const id = (key) => `card-ability-${index}-${key}`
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
  const id = (key) => `card-spells-${index}-${key}`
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

/** Closes the panel with `id`, docked or floating. */
function closePanel(state, id) {
  if (state.columns?.value?.some((column) => column.id === id)) {
    state.closeColumn(id)
  } else {
    state.closeFloating(id)
  }
}

/**
 * Points the editor panel at another card after a save named it, keeping its
 * place: a docked panel is replaced in place, a floating one reopens.
 */
function retarget(state, column, name) {
  const target = cardEditorTarget(name)
  const title = cardEditorTitle(name)
  if (state.replaceColumn?.(column.id, target, { title })) return
  state.closeFloating(column.id)
  state.openFloating(target, { title })
}

/**
 * The card's fields: name and type, defenses, lists, rows and the
 * description.
 */
function CardFields({ draft, patch, onPickPicture }) {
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
  return html`
    <${HorizontalLayout} gap="small" alignItems="end">
      ${field('name', 'Name')} ${number('level', 'Level')}
      <${Select}
        label="Size"
        id="card-editor-size"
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
    <${HorizontalLayout} gap="small" alignItems="end">
      ${number('perception', 'Perception')}
      ${field('senses', 'Senses', { placeholder: 'darkvision, scent (imprecise) 30 feet' })}
    <//>
    ${field('languages', 'Languages', { placeholder: 'Common, Necril' })}
    ${field('skills', 'Skills', { placeholder: 'Athletics +9, Stealth +7' })}
    <div class="numbers" data-attributes>
      ${ATTRIBUTES.map((key) => number(key, key[0].toUpperCase() + key.slice(1)))}
    </div>
    ${field('items', 'Items', { placeholder: 'shortbow, arrows (20)' })}
    <div class="numbers" data-defenses>
      ${number('ac', 'AC')}
      ${Object.entries(SAVES).map(([key, label]) => number(key, label))}
      ${number('hp', 'HP')}
    </div>
    ${field('hpNote', 'HP note', { placeholder: 'negative healing' })}
    ${field('immunities', 'Immunities', { placeholder: 'death effects, disease' })}
    ${field('weaknesses', 'Weaknesses', { placeholder: 'cold iron 5' })}
    ${field('resistances', 'Resistances', { placeholder: 'fire 10 (except magical)' })}
    ${field('speeds', 'Speed', { placeholder: '25 feet, fly 40 feet' })}
    <${Rows}
      title="Strikes"
      what="strike"
      data="strikes"
      rows=${draft.strikes}
      setRows=${rows('strikes')}
      blank=${blankStrike}
      render=${(props) => html`<${StrikeRow} ...${props} />`}
    />
    <${Rows}
      title="Abilities"
      what="ability"
      data="abilities"
      rows=${draft.abilities}
      setRows=${rows('abilities')}
      blank=${blankAbility}
      render=${(props) => html`<${AbilityRow} ...${props} />`}
    />
    <${Rows}
      title="Spellcasting"
      what="spellcasting"
      data="spellcasting"
      rows=${draft.spellcasting}
      setRows=${rows('spellcasting')}
      blank=${blankSpellcasting}
      render=${(props) => html`<${SpellcastingRow} ...${props} />`}
    />
    ${field('feats', 'Feats', { placeholder: 'for characters: Power Attack' })}
    <${H3} style=${{ margin: 0 }}>Notes<//>
    ${field('perceptionNote', 'Perception note')}
    ${field('languageNote', 'Language note')} ${field('acNote', 'AC note')}
    ${field('saveNote', 'Save note', { placeholder: '+1 status to all saves vs. magic' })}
    ${field('speedNote', 'Speed note')}
    <${Input}
      label="Illustration"
      id="card-editor-illustration"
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
    <${Textarea}
      label="Description"
      id="card-editor-description"
      size="small"
      rows=${4}
      value=${draft.body}
      onInput=${(e) => patch({ body: e.target.value })}
    />
  `
}

/**
 * The card editor column view.
 *
 * @param {{ column: { id: string, target: { path: string } }, state?: object,
 *   tools?: (props: { draft: object, setDraft: Function }) => any,
 *   find?: typeof findByName }} props - `tools` draws extra buttons (the
 *   creature builder and Pathbuilder import); `find` looks spells up in the
 *   rules library on save
 */
export function CardEditor({
  column,
  state = workspace,
  tools,
  find = findByName,
}) {
  const theme = currentTheme.value
  const originalName = column.target.path
  const [draft, setDraftState] = useState(
    originalName ? null : draftFromCard(blankCard()),
  )
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [asking, setAsking] = useState(null)
  const [picking, setPicking] = useState(false)
  const starting = useStore(startingCard)

  useEffect(() => {
    if (originalName || !starting) return
    startingCard.value = null
    setDraftState(draftFromCard(starting))
    setDirty(true)
  }, [originalName, starting])

  useEffect(() => {
    if (!originalName) return
    let live = true
    fetchCard(originalName)
      .then((card) => live && setDraftState(draftFromCard(card)))
      .catch((err) => live && setError(err.message))
    return () => {
      live = false
    }
  }, [originalName])

  const setDraft = (next) => {
    setDraftState(next)
    setDirty(true)
  }
  const patch = (fields) => setDraft({ ...draft, ...fields })

  const preview = useMemo(() => (draft ? cardFromDraft(draft) : null), [draft])

  if (!draft) {
    return html`<div class=${editorClass(theme)} data-card-editor>
      <${ErrorPanel} error=${error} />
      ${!error && html`<${Caption}>Loading ${originalName}…<//>`}
    </div>`
  }

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      const card = await withSpellIds(cardFromDraft(draft), find)
      const saved = await saveCard(card, originalName)
      setDraftState(draftFromCard(saved))
      setDirty(false)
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

  const cancel = () => {
    if (dirty) setAsking('discard')
    else closePanel(state, column.id)
  }

  return html`<div class=${editorClass(theme)} data-card-editor=${originalName}>
    <${PanelActions} label="Card editor actions">
      ${tools?.({ draft, setDraft })}
    <//>
    <div class="layout">
      <section class="fields" aria-label="Card fields">
        <${CardFields}
          draft=${draft}
          patch=${patch}
          onPickPicture=${() => setPicking(true)}
        />
      </section>
      <section class="preview" aria-label="Preview">
        <${StatBlock} card=${{ ...preview, name: preview.name || 'Unnamed' }} />
      </section>
    </div>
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
      <${Button} type="button" size="small" color="secondary" onClick=${cancel}
        >Cancel<//
      >
      <${Button}
        type="button"
        size="small"
        icon="save"
        loading=${saving}
        disabled=${!draft.name.trim()}
        onClick=${save}
        >Save<//
      >
    <//>
    ${
      picking &&
      html`<${IllustrationPicker}
        onClose=${() => setPicking(false)}
        onPick=${(path) => {
          setPicking(false)
          patch({ illustration: path })
        }}
      />`
    }
    ${
      asking &&
      html`<${Modal}
        isOpen=${true}
        onClose=${() => setAsking(null)}
        title=${asking === 'delete' ? `Delete ${originalName}?` : 'Close without saving?'}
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
            >Keep editing<//
          >
          <${Button}
            type="button"
            size="small"
            data-confirm=${asking}
            onClick=${
              asking === 'delete' ? remove : () => closePanel(state, column.id)
            }
            >${asking === 'delete' ? 'Delete card' : 'Close'}<//
          >
        <//>`}
      >
        <${Caption}
          >${
            asking === 'delete'
              ? 'Links to this card in documents will find nothing.'
              : 'Your changes to this card will be lost.'
          }<//
        >
      <//>`
    }
  </div>`
}
