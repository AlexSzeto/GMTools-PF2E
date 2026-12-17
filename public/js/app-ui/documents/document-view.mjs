// The formatted document view: snippets rendered as markdown, each editable
// on double-click, and a whole-document editor.
import { html } from 'htm/preact'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Markdown } from '../../custom-ui/layout/markdown/markdown.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { toggleFavorite } from '../workspace/favorites.mjs'
import { PanelActions } from '../workspace/panel-actions.mjs'
import { createStore, useStore } from '../workspace/store.mjs'
import {
  DocumentNameField,
  DocumentTypeField,
  documentType,
  renameDocument,
  setDocumentType,
} from './document-details.mjs'
import { documentRenderers } from './document-renderers.mjs'
import { MarkdownEditor } from './document-editor.mjs'
import { documentSessionFor, useDocument } from './document-session.mjs'
import {
  appendSnippet,
  insertSnippetBefore,
  replaceSnippet,
  splitSnippets,
} from './snippets.mjs'
import { audioMarkdown, imageMarkdown } from '../media-markdown.mjs'
import {
  endAudioDrag,
  isAudioDrag,
  readAudioDrag,
} from '../sound/audio-drag.mjs'
import {
  endImageDrag,
  isImageDrag,
  readImageDrag,
} from '../images/image-drag.mjs'
import {
  endReferenceDrag,
  insertReferenceAfter,
  isReferenceDrag,
  readReferenceDrag,
  referenceMarkdown,
} from '../cards/reference-drag.mjs'
import { taskView } from './task-items.mjs'
import { openHistory } from './history-panel.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { dropAreaBorder } from '../workspace/drop-area.mjs'

const EMPTY_STORE = createStore([])

function snippetClass(theme) {
  return css`
    padding: ${theme.spacing.small.padding} ${theme.spacing.medium.padding};
    margin: 0 -${theme.spacing.medium.padding};
    border: ${dropAreaBorder(theme, false)};
    border-radius: ${theme.border.radius.small};
    & + & {
      margin-top: ${theme.spacing.small.gap};
    }
    &[data-editable]:hover {
      background: ${theme.colors.background.hover};
    }
    &[data-drop-before] {
      border: ${dropAreaBorder(theme, true)};
    }
  `
}

// The formatted document fills the rest of the column, so the empty space
// under the last paragraph takes dropped images too.
function bodyClass() {
  return css`
    display: flex;
    flex-direction: column;
    flex: 1 0 auto;
    & > [data-add-snippet] {
      flex: 1 0 auto;
    }
  `
}

function viewClass() {
  return css`
    display: flex;
    flex-direction: column;
    min-height: 100%;
  `
}

function addSlotClass(theme) {
  return css`
    display: block;
    width: 100%;
    text-align: left;
    font-family: inherit;
    font-size: ${theme.typography.fontSize.medium};
    color: ${theme.colors.text.secondary};
    background: transparent;
    border: ${dropAreaBorder(theme, false)};
    border-radius: ${theme.border.radius.small};
    cursor: text;
    min-height: 3em;
    margin: ${theme.spacing.small.gap} -${theme.spacing.medium.padding} 0;
    width: calc(100% + 2 * ${theme.spacing.medium.padding});
    padding: ${theme.spacing.medium.padding};
    opacity: 0.6;
    &:hover,
    &:focus-visible {
      opacity: 1;
      border-color: ${theme.colors.border.secondary};
      background: ${theme.colors.background.hover};
    }
    &[data-drop-over] {
      opacity: 1;
      border: ${dropAreaBorder(theme, true)};
    }
  `
}

function nameRowClass(theme) {
  return css`
    margin-bottom: ${theme.spacing.small.gap};
  `
}

/**
 * One snippet, formatted.
 *
 * @param {{ snippet: { text: string }, index: number, renderers: object, onToggleTask?: (next: string) => void }} props
 */
export function Snippet({ snippet, index, renderers, onToggleTask, ...rest }) {
  const view = useMemo(
    () => taskView(renderers, snippet.text, onToggleTask),
    [renderers, snippet.text, onToggleTask],
  )
  return html`
    <div
      class=${snippetClass(currentTheme.value)}
      data-snippet=${index}
      ...${rest}
    >
      <${Markdown} content=${view.content} renderers=${view.renderers} />
    </div>
  `
}

/**
 * Formatted snippets of a document. With `onChange`, double-clicking a
 * snippet edits it in place; Escape or leaving the textarea finishes, and
 * Ctrl+Enter finishes and calls `onSave` so the change is saved at once.
 *
 * @param {{ text: string, path?: string, state?: object, registry?: object, links?: object, onChange?: (text: string) => void, onSave?: () => void }} props
 */
export function FormattedDocument({
  text,
  path = '',
  state,
  registry,
  links,
  onChange,
  onSave,
}) {
  // While a snippet is edited, the rest of the document is shown as it was
  // when editing began, and each keystroke splices the draft into that text.
  const [editing, setEditing] = useState(null)
  const base = editing ? editing.base : text
  const snippets = useMemo(() => splitSnippets(base), [base])
  const documents = useStore(state?.documents ?? EMPTY_STORE)
  const renderers = useMemo(
    () =>
      documentRenderers({
        fromPath: path,
        findDocument: state
          ? (target) => documents.find((doc) => doc.path === target)
          : undefined,
        links,
      }),
    [registry, path, documents, links],
  )

  const start = (index) => {
    if (!onChange) return
    setEditing({
      index,
      base: text,
      snippet: snippets[index],
      draft: snippets[index].text,
    })
  }
  // A new paragraph is edited like a snippet that does not exist yet: each
  // keystroke appends the draft to the text as it was when adding began.
  const startNew = () => {
    if (!onChange) return
    setEditing({ index: 'new', base: text, snippet: null, draft: '' })
  }
  const input = (draft) => {
    setEditing((current) => ({ ...current, draft }))
    onChange(
      editing.snippet
        ? replaceSnippet(editing.base, editing.snippet, draft)
        : appendSnippet(editing.base, draft),
    )
  }
  const finish = () => setEditing(null)
  const remove = (index) => {
    onChange(replaceSnippet(text, snippets[index], ''))
    onSave?.()
  }
  // Right-click a paragraph for Edit and Delete; a link or picture inside it
  // keeps its own menu.
  const menu = (event, index) => {
    if (!onChange || event.defaultPrevented) return
    event.preventDefault()
    showContextMenu({
      x: event.clientX,
      y: event.clientY,
      items: [
        {
          id: 'edit-paragraph',
          label: 'Edit',
          icon: 'edit',
          run: () => start(index),
        },
        {
          id: 'delete-paragraph',
          label: 'Delete',
          icon: 'trash',
          run: () => remove(index),
        },
      ],
    })
  }
  const accept = () => {
    finish()
    onSave?.()
  }
  // Ticking a checkbox in view mode rewrites that snippet and saves at once.
  const toggles = useMemo(
    () =>
      onChange
        ? snippets.map((snippet) => (next) => {
            onChange(replaceSnippet(text, snippet, next))
            onSave?.()
          })
        : [],
    [snippets, text, onChange, onSave],
  )

  // Dropping an image from the Images column, a track from the Audio panel
  // (as an audio link), or a card or rules entry (shown in full): on a
  // paragraph it goes just above that paragraph, in the gap between two it
  // goes above the lower one, and under the last one it goes at the end.
  const [dropAt, setDropAt] = useState(null)
  const canDrop = Boolean(onChange) && !editing
  const dropTarget = (event) => {
    const hit = event.target?.closest?.('[data-snippet]')
    if (hit && event.currentTarget.contains(hit)) {
      return Number(hit.getAttribute('data-snippet'))
    }
    for (const node of event.currentTarget.querySelectorAll(
      ':scope > [data-snippet]',
    )) {
      const rect = node.getBoundingClientRect()
      if (rect.height > 0 && event.clientY < rect.top) {
        return Number(node.getAttribute('data-snippet'))
      }
    }
    return 'end'
  }
  const isMediaDrag = (event) =>
    isImageDrag(event) || isAudioDrag(event) || isReferenceDrag(event)
  // A card or rules entry dropped on a card already shown in the document
  // goes to that card's right, in the same paragraph. That card lights up.
  const embedTarget = (event) => {
    if (!isReferenceDrag(event)) return null
    const embed = event.target?.closest?.('[data-reference-embed]')
    const hit = embed?.closest('[data-snippet]')
    if (!hit || !event.currentTarget.contains(hit)) return null
    const index = Array.from(
      hit.querySelectorAll('[data-reference-embed]'),
    ).indexOf(embed)
    return {
      node: embed,
      snippet: Number(hit.getAttribute('data-snippet')),
      index,
    }
  }
  const litEmbed = useRef(null)
  const lightEmbed = (node) => {
    if (litEmbed.current === node) return
    litEmbed.current?.removeAttribute('data-drop-after')
    node?.setAttribute('data-drop-after', '')
    litEmbed.current = node
  }
  const dragOver = (event) => {
    if (!canDrop || !isMediaDrag(event)) return
    event.preventDefault()
    const beside = embedTarget(event)
    lightEmbed(beside?.node ?? null)
    const at = beside ? null : dropTarget(event)
    if (at !== dropAt) setDropAt(at)
    event.dataTransfer.dropEffect = 'copy'
  }
  const dragLeave = (event) => {
    if (event.currentTarget.contains(event.relatedTarget)) return
    setDropAt(null)
    lightEmbed(null)
  }
  const drop = (event) => {
    if (!canDrop || !isMediaDrag(event)) return
    event.preventDefault()
    const beside = embedTarget(event)
    const at = dropTarget(event)
    setDropAt(null)
    lightEmbed(null)
    let markdown = null
    if (isReferenceDrag(event)) {
      const item = readReferenceDrag(event)
      endReferenceDrag()
      if (item) markdown = referenceMarkdown(item)
    } else if (isAudioDrag(event)) {
      const item = readAudioDrag(event)
      endAudioDrag()
      if (item) markdown = audioMarkdown(item)
    } else {
      const item = readImageDrag(event)
      endImageDrag()
      if (item) markdown = imageMarkdown(item)
    }
    if (!markdown) return
    if (beside && snippets[beside.snippet]) {
      const snippet = snippets[beside.snippet]
      onChange(
        replaceSnippet(
          text,
          snippet,
          insertReferenceAfter(snippet.text, beside.index, markdown),
        ),
      )
      onSave?.()
      return
    }
    const snippet = at === 'end' ? null : snippets[at]
    onChange(
      snippet
        ? insertSnippetBefore(text, snippet, markdown)
        : appendSnippet(text, markdown),
    )
    onSave?.()
  }

  const theme = currentTheme.value
  const addSlot = !onChange
    ? null
    : editing?.index === 'new'
      ? html`<div class=${snippetClass(theme)} data-new-snippet>
          <${MarkdownEditor}
            value=${editing.draft}
            onInput=${input}
            onFinish=${finish}
            onAccept=${accept}
            state=${state}
            registry=${registry}
            path=${path}
            autoFocus
            aria-label="New paragraph markdown"
          />
        </div>`
      : html`<button
          type="button"
          class=${addSlotClass(theme)}
          data-add-snippet
          data-drop-over=${dropAt === 'end' ? '' : undefined}
          aria-label="Add a paragraph"
          title="Add a paragraph"
          onClick=${startNew}
        ></button>`

  // Lower-case event props, so the listeners are for the standard event names
  // in every DOM.
  const body = (content) =>
    html`<div
      class=${bodyClass()}
      data-document-body
      ondragover=${dragOver}
      ondragleave=${dragLeave}
      ondrop=${drop}
    >
      ${content}
    </div>`
  if (snippets.length === 0) {
    return body(
      html`<${Caption}
          >This document is
          empty.${onChange ? ' Write below, or use Edit.' : ''}<//
        >${addSlot}`,
    )
  }
  return body(
    html`${snippets.map((snippet, index) =>
      editing?.index === index
        ? html`<div
            class=${snippetClass(currentTheme.value)}
            data-snippet=${index}
            key=${`edit:${snippet.start}`}
          >
            <${MarkdownEditor}
              value=${editing.draft}
              onInput=${input}
              onFinish=${finish}
              onAccept=${accept}
              state=${state}
              registry=${registry}
              path=${path}
              autoFocus
              aria-label="Snippet markdown"
            />
          </div>`
        : html`<${Snippet}
            key=${`${index}:${snippet.start}`}
            snippet=${snippet}
            index=${index}
            renderers=${renderers}
            onToggleTask=${toggles[index]}
            data-editable=${onChange ? '' : undefined}
            data-drop-before=${dropAt === index ? '' : undefined}
            title=${onChange ? 'Double-click to edit, right-click for more' : undefined}
            onDblClick=${() => start(index)}
            onContextMenu=${(event) => menu(event, index)}
          />`,
    )}${addSlot}`,
  )
}

/**
 * The items of a document's actions menu, in order. New document actions go
 * here rather than into the button row.
 *
 * @param {{ editing: boolean, toggleEdit: () => void, linkNames: () => void, history: () => void }} actions
 */
export function documentMenuItems({ editing, toggleEdit, linkNames, history }) {
  return [
    editing
      ? { id: 'edit', label: 'Done editing', icon: 'check', run: toggleEdit }
      : { id: 'edit', label: 'Edit', icon: 'edit', run: toggleEdit },
    { id: 'link-names', label: 'Link names', icon: 'link', run: linkNames },
    { id: 'history', label: 'History…', icon: 'time', run: history },
  ]
}

/** Column view for `document` targets. */
export function DocumentView({ column, state, registry, links }) {
  const { text, error, update } = useDocument(column, state)
  const [whole, setWhole] = useState(false)
  const favorites = useStore(state.favorites)
  // A rename or a new type (here or in the text) updates the list, and so
  // the fields.
  const documents = useStore(state.documents)
  const path = column.target.path
  if (error) return html`<${ErrorPanel} error=${error} />`
  if (text === null) return html`<${Caption}>Loading…<//>`
  const favorite = favorites.includes(path)
  const linkNames = () =>
    registry.openPanel(
      'name-linking',
      { path, title: `Link known names in ${state.documentTitle(path)}` },
      { key: path },
    )
  const openMenu = (event) => {
    // Under the button, opening to the left: the button sits at the top
    // right, so the menu's right edge lines up with the button's.
    const rect = event.currentTarget.getBoundingClientRect()
    showContextMenu({
      x: rect.right,
      y: rect.bottom + parseFloat(currentTheme.value.spacing.small.gap),
      align: 'right',
      items: documentMenuItems({
        editing: whole,
        toggleEdit: () => setWhole(!whole),
        linkNames,
        history: () => openHistory(registry, column),
      }),
    })
  }
  return html`
    <div class=${viewClass()} data-document-view>
      <${PanelActions}
        label="Document actions"
        data-document-actions
        style=${{ marginBottom: currentTheme.value.spacing.small.gap }}
      >
        <${Button}
          size="small"
          icon="heart"
          color=${favorite ? 'primary' : 'secondary'}
          aria-pressed=${favorite}
          aria-label="Favorite"
          title=${favorite ? 'Remove from favorites' : 'Add to favorites'}
          onClick=${() => toggleFavorite(state, path)}
        />
        <${Button}
          size="small"
          icon="menu"
          color="secondary"
          aria-label="Document actions"
          aria-haspopup="menu"
          title="Document actions"
          data-document-menu
          onClick=${openMenu}
        />
      <//>
      ${
        whole &&
        html`<div class=${nameRowClass(currentTheme.value)} data-document-name>
          <${HorizontalLayout} gap="small" alignItems="flex-start">
            <${DocumentNameField}
              id=${`document-name-${path}`}
              current=${state.documentTitle(path)}
              onCommit=${(name) => renameDocument(state, path, name)}
            />
            <${DocumentTypeField}
              id=${`document-type-${path}`}
              current=${documentType(documents, path)}
              documents=${documents}
              onCommit=${(type) =>
                setDocumentType(state, path, type).catch((error) =>
                  state.notify(
                    `Could not set the type of ${state.documentTitle(path)}: ${error.message}`,
                    { level: 'error' },
                  ),
                )}
            />
          <//>
        </div>`
      }
      ${
        whole
          ? html`<${MarkdownEditor}
              value=${text}
              onInput=${update}
              onFinish=${() => setWhole(false)}
              onAccept=${() => setWhole(false)}
              state=${state}
              registry=${registry}
              path=${path}
              whole
              autoFocus
              aria-label="Document markdown"
            />`
          : html`<${FormattedDocument}
              text=${text}
              path=${path}
              state=${state}
              registry=${registry}
              links=${links}
              onChange=${update}
              onSave=${() => documentSessionFor(state).save(path)}
            />`
      }
    </div>
  `
}
