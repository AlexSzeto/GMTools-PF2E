// The name generator: a modal opened from the editor's helper menu for one
// kind of name. A short description, then names with their meaning and
// description; clicking one inserts it into the editor it came from, and
// Copy description copies its description.
import { html } from 'htm/preact'
import { useContext, useEffect, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Textarea } from '../../custom-ui/io/textarea.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { H2 } from '../../custom-ui/themed-base.mjs'
import { sendToClipboard } from '../../custom-ui/util.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import {
  hasEditor,
  holdEditor,
  insertIntoEditor,
  releaseEditor,
  settleEditor,
} from './editor-targets.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import {
  TooltipContext,
  tooltipHandlers,
} from '../../custom-ui/overlays/tooltip.mjs'

/** Name kinds, in the order the helper menu lists them. */
export const NAME_KINDS = [
  {
    id: 'person',
    label: 'Person',
    icon: 'user',
    example: 'gruff half-orc smith',
  },
  { id: 'place', label: 'Place', icon: 'map', example: 'ruined dwarven keep' },
  {
    id: 'tavern',
    label: 'Tavern',
    icon: 'home',
    example: 'rowdy dockside inn',
  },
  {
    id: 'faction',
    label: 'Faction',
    icon: 'group',
    example: 'stern dwarf mining clan',
  },
  { id: 'item', label: 'Item', icon: 'star', example: 'cursed silver dagger' },
]

/**
 * Asks the server for names.
 *
 * @param {{ kind: string, prompt: string }} request
 * @returns {Promise<{ name: string, meaning: string, description: string }[]>}
 */
export async function requestNames({ kind, prompt }) {
  const res = await fetch('/api/helpers/names', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, prompt }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error ?? res.statusText)
  return body.names
}

function panelClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 100%;
  `
}

function submitRowClass() {
  return css`
    display: flex;
    justify-content: flex-end;
  `
}

function resultsClass(theme) {
  return css`
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.small.gap};
    max-height: 50vh;
    overflow-y: auto;
    & > li {
      position: relative;
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: ${theme.spacing.small.gap};
      align-items: start;
      border-radius: ${theme.border.radius.small};
      background: ${theme.colors.background.secondary};
    }
    /* With an editor, the whole entry, Copy description included, is the
       insert target: the button's ::after covers the row, and the copy
       button sits above it. */
    & > li.insertable {
      cursor: pointer;
    }
    & > li.insertable:hover,
    & > li.insertable:has(.entry:focus-visible) {
      background: ${theme.colors.background.hover};
    }
    & .entry {
      display: flex;
      flex-direction: column;
      width: 100%;
      text-align: left;
      font: inherit;
      color: inherit;
      border: none;
      background: transparent;
      padding: ${theme.spacing.small.padding} ${theme.spacing.medium.padding};
      border-radius: ${theme.border.radius.small};
    }
    & button.entry {
      cursor: pointer;
      outline: none;
    }
    & button.entry::after {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: ${theme.border.radius.small};
    }
    & .heading {
      display: flex;
      flex-direction: column;
      padding-bottom: ${theme.spacing.small.padding};
    }
    & strong {
      color: ${theme.colors.text.primary};
    }
    & .meaning {
      font-style: italic;
      color: ${theme.colors.text.secondary};
      font-size: ${theme.typography.fontSize.small};
    }
    & .description {
      color: ${theme.colors.text.secondary};
      font-size: ${theme.typography.fontSize.small};
    }
    & .copy {
      position: relative;
      z-index: 1;
      padding: ${theme.spacing.small.padding} ${theme.spacing.small.padding} 0 0;
    }
  `
}

/**
 * @param {{ kind?: string, target?: string, prompt?: string, state?: object, close: () => void }} props
 *   `prompt` fills the description, for example with the text selected in
 *   the editor when the helper opened.
 */
export function NameHelperPanel({
  kind = 'person',
  target,
  prompt: initialPrompt = '',
  state = workspace,
  close,
}) {
  const tip = useContext(TooltipContext)
  const [prompt, setPrompt] = useState(initialPrompt)
  const [names, setNames] = useState([])
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const form = useRef(null)
  const theme = currentTheme.value

  // Start typing the description at once.
  useEffect(() => {
    const timer = setTimeout(() => {
      const textarea = form.current?.querySelector('textarea')
      if (!textarea) return
      textarea.focus()
      // A description filled from the editor's selection: type on after it.
      const end = textarea.value.length
      textarea.setSelectionRange?.(end, end)
    }, 0)
    return () => clearTimeout(timer)
  }, [])

  // Keep the editor that opened the helper open until the helper closes.
  useEffect(() => {
    if (!target) return
    holdEditor(target, 'name-helper')
    return () => {
      releaseEditor(target, 'name-helper')
      setTimeout(() => settleEditor(target), 0)
    }
  }, [target])

  const generate = async (event) => {
    event?.preventDefault()
    if (!prompt.trim() || busy) return
    setBusy(true)
    setError(null)
    try {
      setNames(await requestNames({ kind, prompt: prompt.trim() }))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  // Ctrl+Enter generates; Enter alone starts a new line.
  const onKeyDown = (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey))
      generate(event)
  }

  const insert = (name) => {
    releaseEditor(target, 'name-helper')
    if (!insertIntoEditor(target, name)) {
      setError('The editor this helper came from is closed. Use Copy instead.')
      return
    }
    close()
  }

  const copy = async (entry) => {
    if (await sendToClipboard(entry.description)) {
      state.notify(`Copied the description of ${entry.name}`, {
        level: 'success',
      })
    }
  }

  const canInsert = Boolean(target) && hasEditor(target)
  const example = NAME_KINDS.find((k) => k.id === kind)?.example ?? ''

  return html`
    <form class=${panelClass(theme)} onSubmit=${generate} ref=${form}>
      <${Textarea}
        label="Description"
        id="name-helper-prompt"
        widthScale="full"
        rows=${3}
        placeholder=${example}
        value=${prompt}
        onInput=${(e) => setPrompt(e.target.value)}
        onKeyDown=${onKeyDown}
      />
      <div class=${submitRowClass()}>
        <${Button}
          type="submit"
          icon="sparkles"
          disabled=${!prompt.trim() || busy}
          loading=${busy}
          tooltip="generate (Ctrl+Enter)"
          >Generate<//
        >
      </div>
      <${ErrorPanel} error=${error} />
      ${
        names.length > 0 &&
        html`<${H2} id="name-helper-results" style=${{ margin: 0 }}>
            Generate Results
          <//>
          <ul
            class=${resultsClass(theme)}
            aria-labelledby="name-helper-results"
          >
            ${names.map((n) => {
              const body = html`<span class="heading">
                  <strong>${n.name}</strong>
                  ${n.meaning && html`<span class="meaning">${n.meaning}</span>`}
                </span>
                ${
                  n.description &&
                  html`<span class="description">${n.description}</span>`
                }`
              return html`<li
                key=${n.name}
                class=${canInsert ? 'insertable' : undefined}
              >
                ${
                  canInsert
                    ? html`<button
                        type="button"
                        class="entry"
                        aria-label=${`insert ${n.name}`}
                        ...${tooltipHandlers(tip, `insert ${n.name}`)}
                        onClick=${() => insert(n.name)}
                      >
                        ${body}
                      </button>`
                    : html`<div class="entry">${body}</div>`
                }
                ${
                  n.description &&
                  html`<span class="copy"
                    ><${Button}
                      type="button"
                      size="small"
                      icon="copy"
                      color="secondary"
                      aria-label=${`Copy the description of ${n.name}`}
                      onClick=${() => copy(n)}
                      >Copy Description<//
                    ></span
                  >`
                }
              </li>`
            })}
          </ul>`
      }
    </form>
  `
}
