// The card editor column: a draft of one reference card (or a new one) with
// its fields, its stat lines and a live stat block beside them. Save,
// rename and delete go to the card library; nothing is saved before Save.
import { html } from 'htm/preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Checkbox } from '../../custom-ui/io/checkbox.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { Textarea } from '../../custom-ui/io/textarea.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, H3, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { ACTION_CHOICES, ACTION_COSTS } from '../../shared/card-format.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { fetchImageLibrary } from '../images/image-library.mjs'
import { ResultItem, ResultList } from '../result-list.mjs'
import { PanelActions } from '../workspace/panel-actions.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import {
  CARD_ART_PREFIX,
  deleteCard,
  fetchCard,
  fetchCardIllustrations,
  saveCard,
} from './card-api.mjs'
import { StatBlock } from './stat-block.mjs'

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
 * Opens the editor for a card (or a new card) in a column beside, or
 * focuses it where it is.
 */
export function openCardEditor(state, name = '') {
  return state.openColumn(cardEditorTarget(name), {
    placement: 'beside',
    title: cardEditorTitle(name),
  })
}

/** A blank card for the editor. */
export function blankCard() {
  return { name: '', type: '', traits: [], stats: [] }
}

/** A blank stat line. */
export function blankLine() {
  return { name: '', text: '', newline: true }
}

/** Traits from the comma-separated field. */
export function parseTraits(text) {
  return String(text ?? '')
    .split(',')
    .map((trait) => trait.trim())
    .filter(Boolean)
}

/**
 * The card a draft saves as: the traits field split, empty stat lines and
 * empty optional fields dropped. Fields the editor does not know are kept.
 */
export function cardFromDraft(draft) {
  const { traitText, ...card } = draft
  card.name = String(card.name ?? '').trim()
  card.type = String(card.type ?? '').trim()
  card.traits = parseTraits(traitText)
  card.stats = (card.stats ?? [])
    .filter((stat) => stat.name.trim() || stat.text.trim())
    .map((stat) => {
      const line = { ...stat, name: stat.name.trim() }
      if (!line.action) delete line.action
      if (!line.newline) delete line.newline
      if (!line.hr) delete line.hr
      return line
    })
  for (const key of ['description', 'illustration', 'fullFrameImage']) {
    if (typeof card[key] === 'string' && !card[key].trim()) delete card[key]
  }
  return card
}

/** A draft of a card: a copy with its traits as text. */
export function draftFromCard(card) {
  const copy = JSON.parse(JSON.stringify(card))
  return {
    ...copy,
    traitText: (copy.traits ?? []).join(', '),
    stats: (copy.stats ?? []).map((stat) => ({
      ...stat,
      name: String(stat.name ?? ''),
      text: String(stat.text ?? ''),
    })),
  }
}

const ACTION_OPTIONS = [
  { label: 'No action', value: '' },
  ...ACTION_CHOICES.map((action) => ({
    label: `${ACTION_COSTS[action].glyph} ${ACTION_COSTS[action].label}`,
    value: action,
  })),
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
    & .lines {
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.small.gap};
    }
    & .line {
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

/**
 * One stat line's fields: name, action, text, its two layout switches and
 * its move and remove buttons.
 */
function LineEditor({ line, index, count, onChange, onMove, onRemove }) {
  const set = (patch) => onChange({ ...line, ...patch })
  return html`<li class="line" data-stat-line=${index}>
    <${HorizontalLayout} gap="small" alignItems="end">
      <${Input}
        label="Name"
        id=${`card-line-${index}-name`}
        size="small"
        widthScale="compact"
        value=${line.name}
        onInput=${(e) => set({ name: e.target.value })}
      />
      <${Select}
        label="Action"
        id=${`card-line-${index}-action`}
        size="small"
        widthScale="normal"
        options=${ACTION_OPTIONS}
        value=${line.action ?? ''}
        onChange=${(e) => set({ action: e.target.value })}
      />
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
        title="Remove line"
        aria-label="Remove line"
        onClick=${onRemove}
      />
    <//>
    <${Input}
      label="Text"
      id=${`card-line-${index}-text`}
      size="small"
      widthScale="full"
      value=${line.text}
      onInput=${(e) => set({ text: e.target.value })}
    />
    <${HorizontalLayout} gap="medium">
      <${Checkbox}
        label="New line"
        size="small"
        widthScale="auto"
        checked=${Boolean(line.newline)}
        onChange=${(e) => set({ newline: e.target.checked })}
      />
      <${Checkbox}
        label="Rule above"
        size="small"
        widthScale="auto"
        checked=${Boolean(line.hr)}
        onChange=${(e) => set({ hr: e.target.checked })}
      />
    <//>
  </li>`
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
 * The card editor column view.
 *
 * @param {{ column: { id: string, target: { path: string } }, state?: object,
 *   tools?: (props: { draft: object, setDraft: Function }) => any }} props -
 *   `tools` draws extra buttons (the creature builder and Pathbuilder import)
 */
export function CardEditor({ column, state = workspace, tools }) {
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
  const setLines = (stats) => patch({ stats })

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
      const saved = await saveCard(cardFromDraft(draft), originalName)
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

  const lines = draft.stats
  const moveLine = (index, by) => {
    const next = lines.slice()
    const [line] = next.splice(index, 1)
    next.splice(index + by, 0, line)
    setLines(next)
  }

  return html`<div class=${editorClass(theme)} data-card-editor=${originalName}>
    <${PanelActions} label="Card editor actions">
      ${tools?.({ draft, setDraft })}
    <//>
    <div class="layout">
      <section class="fields" aria-label="Card fields">
        <${HorizontalLayout} gap="small">
          <${Input}
            label="Name"
            id="card-editor-name"
            size="small"
            widthScale="full"
            value=${draft.name}
            onInput=${(e) => patch({ name: e.target.value })}
          />
          <${Input}
            label="Type"
            id="card-editor-type"
            size="small"
            widthScale="normal"
            placeholder="Creature 3"
            value=${draft.type}
            onInput=${(e) => patch({ type: e.target.value })}
          />
        <//>
        <${Input}
          label="Traits"
          id="card-editor-traits"
          size="small"
          widthScale="full"
          placeholder="Medium, Undead"
          value=${draft.traitText}
          onInput=${(e) => patch({ traitText: e.target.value })}
        />
        <${Input}
          label="Illustration"
          id="card-editor-illustration"
          size="small"
          widthScale="full"
          value=${draft.illustration ?? ''}
          onInput=${(e) => patch({ illustration: e.target.value })}
          buttonProps=${{
            icon: 'image',
            title: 'Pick a picture',
            onClick: () => setPicking(true),
          }}
        />
        <${H3} style=${{ margin: 0 }}>Stat lines<//>
        ${lines.length === 0 && html`<${Caption}>No stat lines yet.<//>`}
        <ol class="lines" style=${{ listStyle: 'none', margin: 0, padding: 0 }}>
          ${lines.map(
            (line, index) =>
              html`<${LineEditor}
                key=${index}
                line=${line}
                index=${index}
                count=${lines.length}
                onChange=${(next) =>
                  setLines(lines.map((l, i) => (i === index ? next : l)))}
                onMove=${(by) => moveLine(index, by)}
                onRemove=${() => setLines(lines.filter((_, i) => i !== index))}
              />`,
          )}
        </ol>
        <div>
          <${Button}
            type="button"
            size="small"
            color="secondary"
            icon="plus"
            onClick=${() => setLines([...lines, blankLine()])}
            >Add line<//
          >
        </div>
        <${Textarea}
          label="Description"
          id="card-editor-description"
          size="small"
          rows=${4}
          value=${draft.description ?? ''}
          onInput=${(e) => patch({ description: e.target.value })}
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
