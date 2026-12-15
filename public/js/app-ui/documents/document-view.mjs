// The formatted document view: snippets rendered as markdown, each editable
// on double-click, and a whole-document editor.
import { html } from 'htm/preact'
import { useMemo, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { Markdown } from '../../custom-ui/layout/markdown/markdown.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import {
  parseFrontMatter,
  setFrontMatterField,
} from '../../shared/front-matter.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { typeOptions } from '../workspace/document-types.mjs'
import { toggleFavorite } from '../workspace/favorites.mjs'
import { PanelActions } from '../workspace/panel-actions.mjs'
import { createStore, useStore } from '../workspace/store.mjs'
import { documentRenderers } from './document-renderers.mjs'
import { MarkdownEditor } from './document-editor.mjs'
import { documentSessionFor, useDocument } from './document-session.mjs'
import { appendSnippet, replaceSnippet, splitSnippets } from './snippets.mjs'
import { taskView } from './task-items.mjs'
import { ErrorPanel } from '../error-panel.mjs'

const EMPTY_STORE = createStore([])

function snippetClass(theme) {
  return css`
    padding: ${theme.spacing.small.padding} ${theme.spacing.medium.padding};
    margin: 0 -${theme.spacing.medium.padding};
    border-radius: ${theme.border.radius.small};
    & + & {
      margin-top: ${theme.spacing.small.gap};
    }
    &[data-editable]:hover {
      background: ${theme.colors.background.hover};
    }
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
    border: 1px dashed transparent;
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
  `
}

function typeRowClass(theme) {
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
          aria-label="Add a paragraph"
          title="Add a paragraph"
          onClick=${startNew}
        ></button>`

  if (snippets.length === 0) {
    return html`<${Caption}
        >This document is
        empty.${onChange ? ' Write below, or use Edit.' : ''}<//
      >${addSlot}`
  }
  return html`${snippets.map((snippet, index) =>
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
          title=${onChange ? 'Double-click to edit, right-click for more' : undefined}
          onDblClick=${() => start(index)}
          onContextMenu=${(event) => menu(event, index)}
        />`,
  )}${addSlot}`
}

/** Column view for `document` targets. */
export function DocumentView({ column, state, registry, links }) {
  const { text, error, update } = useDocument(column, state)
  const [whole, setWhole] = useState(false)
  const favorites = useStore(state.favorites)
  const path = column.target.path
  if (error) return html`<${ErrorPanel} error=${error} />`
  if (text === null) return html`<${Caption}>Loading…<//>`
  const type = parseFrontMatter(text).data.type
  const current = typeof type === 'string' ? type.trim().toLowerCase() : ''
  const favorite = favorites.includes(path)
  const changeType = (value) => {
    update(setFrontMatterField(text, 'type', value || null))
    // Save now so the file browser regroups the document.
    documentSessionFor(state).save(path)
  }
  return html`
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
        title=${favorite ? 'Remove from favorites' : 'Add to favorites'}
        onClick=${() => toggleFavorite(state, path)}
        >Favorite<//
      >
      <${Button}
        size="small"
        icon="link"
        color="secondary"
        title="Link names of characters, places and other typed documents"
        onClick=${() =>
          registry.openPanel(
            'name-linking',
            { path, title: `Link known names in ${state.documentTitle(path)}` },
            { key: path },
          )}
        >Link names<//
      >
      <${Button}
        size="small"
        icon=${whole ? 'check' : 'edit'}
        color=${whole ? 'primary' : 'secondary'}
        onClick=${() => setWhole(!whole)}
        >${whole ? 'Done' : 'Edit'}<//
      >
    <//>
    ${
      whole &&
      html`<div class=${typeRowClass(currentTheme.value)} data-document-type>
        <${Select}
          id=${`document-type-${path}`}
          label="Document type"
          size="small"
          widthScale="normal"
          options=${typeOptions(current || null).map((o) =>
            o.value ? o : { ...o, label: 'No type' },
          )}
          value=${current}
          onChange=${(e) => changeType(e.target.value)}
        />
      </div>`
    }
    ${
      whole
        ? html`<${MarkdownEditor}
            value=${text}
            onInput=${update}
            onFinish=${() => setWhole(false)}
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
  `
}
