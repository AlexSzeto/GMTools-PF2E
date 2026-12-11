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
import { typeOptions } from '../workspace/document-types.mjs'
import { toggleFavorite } from '../workspace/favorites.mjs'
import { createStore, useStore } from '../workspace/store.mjs'
import { documentRenderers } from './document-renderers.mjs'
import { MarkdownEditor } from './document-editor.mjs'
import { documentSessionFor, useDocument } from './document-session.mjs'
import { openImage } from './image-panel.mjs'
import { replaceSnippet, splitSnippets } from './snippets.mjs'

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

function toolbarClass(theme) {
  return css`
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: ${theme.spacing.small.gap};
    margin-bottom: ${theme.spacing.small.gap};
  `
}

/**
 * One snippet, formatted.
 *
 * @param {{ snippet: { text: string }, index: number, renderers: object }} props
 */
export function Snippet({ snippet, index, renderers, ...rest }) {
  return html`
    <div
      class=${snippetClass(currentTheme.value)}
      data-snippet=${index}
      ...${rest}
    >
      <${Markdown} content=${snippet.text} renderers=${renderers} />
    </div>
  `
}

/**
 * Formatted snippets of a document. With `onChange`, double-clicking a
 * snippet edits it in place; Escape or leaving the textarea finishes.
 *
 * @param {{ text: string, path?: string, state?: object, registry?: object, links?: object, onChange?: (text: string) => void }} props
 */
export function FormattedDocument({
  text,
  path = '',
  state,
  registry,
  links,
  onChange,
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
        onImage: (src, alt) => registry && openImage(registry, src, alt),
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
  const input = (draft) => {
    setEditing((current) => ({ ...current, draft }))
    onChange(replaceSnippet(editing.base, editing.snippet, draft))
  }
  const finish = () => setEditing(null)

  if (snippets.length === 0) {
    return html`<${Caption}
      >This document is empty.${onChange ? ' Use Edit to write it.' : ''}<//
    >`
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
          data-editable=${onChange ? '' : undefined}
          title=${onChange ? 'Double-click to edit' : undefined}
          onDblClick=${() => start(index)}
        />`,
  )}`
}

/** Column view for `document` targets. */
export function DocumentView({ column, state, registry, links }) {
  const { text, error, update } = useDocument(column, state)
  const [whole, setWhole] = useState(false)
  const favorites = useStore(state.favorites)
  const path = column.target.path
  if (error) return html`<${Caption}>${error.message}<//>`
  if (text === null) return html`<${Caption}>Loading…<//>`
  const type = parseFrontMatter(text).data.type
  const current = typeof type === 'string' ? type.trim().toLowerCase() : ''
  const starred = favorites.includes(path)
  const changeType = (value) => {
    update(setFrontMatterField(text, 'type', value || null))
    // Save now so the file browser regroups the document.
    documentSessionFor(state).save(path)
  }
  return html`
    <div class=${toolbarClass(currentTheme.value)}>
      <${Select}
        size="small"
        widthScale="auto"
        aria-label="Document type"
        tooltip="Document type"
        options=${typeOptions(current || null).map((o) =>
          o.value ? o : { ...o, label: 'No type' },
        )}
        value=${current}
        onChange=${(e) => changeType(e.target.value)}
      />
      <${Button}
        size="small"
        icon="star"
        color=${starred ? 'primary' : 'secondary'}
        aria-pressed=${starred}
        aria-label=${starred ? 'Remove from favorites' : 'Add to favorites'}
        title=${starred ? 'Remove from favorites' : 'Add to favorites'}
        onClick=${() => toggleFavorite(state, path)}
      />
      <${Button}
        size="small"
        icon=${whole ? 'check' : 'edit'}
        color=${whole ? 'primary' : 'secondary'}
        onClick=${() => setWhole(!whole)}
        >${whole ? 'Done' : 'Edit'}<//
      >
    </div>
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
          />`
    }
  `
}
