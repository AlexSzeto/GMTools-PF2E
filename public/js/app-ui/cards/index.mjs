// Reference cards: the card column, `card:` links and their actions, the
// Cards panel with its menu entry, and the card editor.
import { html } from 'htm/preact'
import { registerColumnView } from '../workspace/column-views.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { registerLinkScheme } from '../workspace/link-schemes.mjs'
import { panels } from '../workspace/panel-registry.mjs'
import { targetId, workspace } from '../workspace/workspace-state.mjs'
import { cardTarget } from './card-api.mjs'
import { CardEditor, CARD_EDITOR_KIND, openCardEditor } from './card-editor.mjs'
import { CARD_COLUMN_WIDTH } from '../rules/entry-block.mjs'
import { CardView } from './card-view.mjs'
import { CardBuilderTools } from './creature-builder-panel.mjs'
import { CardsPanel } from './cards-panel.mjs'
import {
  CARD_VISUAL_EDITOR_KIND,
  VisualCardEditor,
  openVisualCardEditor,
} from './visual-card-editor.mjs'
import { DcPanel, DCS_TARGET } from './dc-panel.mjs'

/** The Cards panel's target: there is one library, so one panel. */
export const CARDS_TARGET = Object.freeze({ kind: 'cards', path: 'cards' })

/** Opens the Cards panel floating over the columns, or focuses it. */
export function openCardsPanel(state) {
  return state.openFloating(CARDS_TARGET, { title: 'Cards' })
}

/** Opens the DCs panel floating over the columns, or focuses it. */
export function openDcPanel(state) {
  return state.openFloating(DCS_TARGET, { title: 'DCs' })
}

/** Floats a card over the columns, or focuses it where it is. */
export function floatCard(state, name) {
  return state.openFloating(cardTarget(name), { title: name })
}

/**
 * Card editor buttons other features add (the creature builder and
 * Pathbuilder import): functions of `{ draft, setDraft, registry }` that
 * return buttons.
 */
const editorTools = [
  (props) => html`<${CardBuilderTools} key="builder" ...${props} />`,
]

/** Panel actions other features add to the visual card editor. */
const visualEditorTools = []

/** Adds buttons to the visual card editor's toolbar. */
export function registerVisualEditorTool(tool) {
  visualEditorTools.push(tool)
}

/** Adds buttons to the card editor's toolbar. */
export function registerCardEditorTool(tool) {
  editorTools.push(tool)
}

/**
 * Registers the card views, `card:` links and their actions, and the Cards
 * menu entry for a workspace.
 *
 * @param {{ state?: object, registry?: object, links?: object }} [deps]
 */
export function cardsFor({
  state = workspace,
  registry = panels,
  links = linkActions,
} = {}) {
  registerColumnView(
    'card',
    ({ column }) => html`<${CardView} column=${column} links=${links} />`,
    { width: CARD_COLUMN_WIDTH },
  )
  registerColumnView(
    CARD_VISUAL_EDITOR_KIND,
    ({ column }) =>
      html`<${VisualCardEditor}
        column=${column}
        state=${state}
        tools=${(props) => visualEditorTools.map((tool) => tool({ ...props, state }))}
      />`,
    { title: 'Card editor (visual)' },
  )
  registerColumnView(
    CARD_EDITOR_KIND,
    ({ column }) =>
      html`<${CardEditor}
        column=${column}
        state=${state}
        tools=${(props) =>
          editorTools.map((tool) => tool({ ...props, registry, state }))}
      />`,
    { title: 'Card editor' },
  )
  registerColumnView(
    'cards',
    () =>
      html`<${CardsPanel}
        links=${links}
        onNew=${() => openCardEditor(state)}
        onNewVisual=${() => openVisualCardEditor(state)}
      />`,
    { title: 'Cards' },
  )

  state.registerMenuEntry({
    id: 'cards',
    label: 'Cards',
    icon: 'file-detail',
    onClick: () => openCardsPanel(state),
  })

  registerColumnView('dcs', () => html`<${DcPanel} />`, { title: 'DCs' })

  state.registerMenuEntry({
    id: 'dcs',
    label: 'DCs',
    icon: 'dice-5',
    onClick: () => openDcPanel(state),
  })

  registerLinkScheme('card', (name) => cardTarget(name))

  links.registerViewer('card', (target) => floatCard(state, target.path))

  links.registerLinkAction('card', {
    id: 'open-column',
    label: 'Open in a column',
    icon: 'dock-bottom-1',
    run: (target) => {
      const id = targetId(target)
      if (state.floating?.value?.some((panel) => panel.id === id)) {
        return state.dockFloating(id)
      }
      return state.openColumn(target, {
        placement: 'beside',
        title: target.path,
      })
    },
  })

  links.registerLinkAction('card', {
    id: 'edit',
    label: 'Edit card',
    icon: 'edit',
    run: (target) => openCardEditor(state, target.path),
  })

  links.registerLinkAction('card', {
    id: 'edit-visual',
    label: 'Edit card (visual)',
    icon: 'edit',
    run: (target) => openVisualCardEditor(state, target.path),
  })

  return { state, registry, links }
}
