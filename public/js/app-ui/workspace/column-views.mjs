// Column view registry: which component renders a column of a given kind.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { styled } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { fetchDocumentText } from './campaign-api.mjs'
import {
  DEFAULT_COLUMN_WIDTH,
  countWords,
  setDefaultColumnWidth,
  workspace,
} from './workspace-state.mjs'
import { ErrorPanel } from '../error-panel.mjs'

const views = new Map()
const titles = new Map()
const statuses = new Map()
const titleViews = new Map()
const menus = new Map()
const heights = new Map()

/**
 * Height in px of a floating panel whose kind sets none: 3/4 of the default
 * column width.
 */
export const FLOATING_HEIGHT = Math.round(DEFAULT_COLUMN_WIDTH * 0.75)

/**
 * Sets the component that renders columns of `kind`. It receives
 * `{ column, state, registry, links }`. `title` names a column of that kind
 * when the layout is restored: a string, or a function of its target (a card
 * named from its path); without it the column is named like a document.
 * `status`, when given, is a component drawn in the column's header before
 * the Close button, with the same props (a document's save status).
 * `menu(column, { state, registry })`, when given, returns extra items for the
 * column's right-click menu, shown above Close panel.
 * `width`, when given, is the width in px a column of that kind opens at
 * (docked or floating) instead of `DEFAULT_COLUMN_WIDTH`. `height`, when
 * given, is the height in px it has floating, instead of `FLOATING_HEIGHT`
 * (a docked column is always as tall as the workspace).
 * `titleView`, when given, is a component that draws the header's title,
 * with `{ column, state, text }`, in place of the plain text (a spell's
 * clickable rank). The column's stored title is still what the tray, the
 * drag image and the tooltip use.
 *
 * @param {string} kind
 * @param {Function} component
 * @param {{ title?: string|Function, status?: Function, menu?: Function,
 *   width?: number, height?: number, titleView?: Function }} [options]
 */
export function registerColumnView(
  kind,
  component,
  { title, status, menu, width, height, titleView } = {},
) {
  views.set(kind, component)
  setDefaultColumnWidth(kind, width)
  if (title) titles.set(kind, title)
  else titles.delete(kind)
  if (status) statuses.set(kind, status)
  else statuses.delete(kind)
  if (titleView) titleViews.set(kind, titleView)
  else titleViews.delete(kind)
  if (menu) menus.set(kind, menu)
  else menus.delete(kind)
  if (height) heights.set(kind, height)
  else heights.delete(kind)
}

/**
 * The extra right-click menu items of a column, from its kind's `menu`.
 * @returns {object[]}
 */
export function columnMenuItems(column, deps) {
  return menus.get(column.target.kind)?.(column, deps) ?? []
}

/** The height in px a floating panel of `kind` has. */
export function defaultFloatingHeight(kind) {
  return heights.get(kind) ?? FLOATING_HEIGHT
}

/** The header title component registered for `kind`, or null. */
export function getColumnTitleView(kind) {
  return titleViews.get(kind) ?? null
}

/** The header status component registered for `kind`, or null. */
export function getColumnStatus(kind) {
  return statuses.get(kind) ?? null
}

/** The title of a column showing `target`. */
export function columnTitle(target, state = workspace) {
  const title = titles.get(target.kind)
  if (typeof title === 'function') return title(target)
  return title ?? state.documentTitle(target.path)
}

/** The component registered for `kind`, or a fallback that says so. */
export function getColumnView(kind) {
  return views.get(kind) ?? UnknownView
}

function UnknownView({ column }) {
  return html`<${Caption}>Nothing can show a ${column.target.kind} yet.<//>`
}

const RawText = styled('div')`
  white-space: pre-wrap;
  word-break: break-word;
  font-family: ${() => currentTheme.value.monotype.fontFamily};
  font-size: ${() => currentTheme.value.monotype.fontSize.medium};
  color: ${() => currentTheme.value.colors.text.primary};
`

/**
 * Loads a document's markdown once per path. Reports the word count when the
 * column is the document column.
 */
export function useDocumentText(column, state = workspace) {
  const [result, setResult] = useState({ text: null, error: null })
  const path = column.target.path
  useEffect(() => {
    let live = true
    setResult({ text: null, error: null })
    fetchDocumentText(path)
      .then((text) => {
        if (!live) return
        setResult({ text, error: null })
        if (column.role === 'document') state.wordCount.value = countWords(text)
      })
      .catch((error) => {
        if (!live) return
        setResult({ text: null, error })
        state.notify(`Could not open ${column.title}: ${error.message}`, {
          level: 'error',
        })
      })
    return () => {
      live = false
    }
  }, [path, column.role])
  return result
}

/** Shows a document's raw markdown. `markdown-documents` replaces it. */
function RawDocumentView({ column, state }) {
  const { text, error } = useDocumentText(column, state)
  if (error) return html`<${ErrorPanel} error=${error} />`
  if (text === null) return html`<${Caption}>Loading…<//>`
  return html`<${RawText}>${text}<//>`
}

registerColumnView('document', RawDocumentView)
