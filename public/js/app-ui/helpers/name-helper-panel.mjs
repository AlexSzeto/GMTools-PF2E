// The name generator: a modal opened from the editor's helper menu for one
// kind of name. A short description, then names with their meaning and
// description; clicking one inserts it into the editor it came from, and
// Copy description copies its description.
import { html } from 'htm/preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Textarea } from '../../custom-ui/io/textarea.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { sendToClipboard } from '../../custom-ui/util.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import {
  hasEditor,
  holdEditor,
  insertIntoEditor,
  releaseEditor,
  settleEditor,
} from './editor-targets.mjs'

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
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: ${theme.spacing.small.gap};
      align-items: start;
      border-radius: ${theme.border.radius.small};
      background: ${theme.colors.background.secondary};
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
    }
    & button.entry:hover,
    & button.entry:focus-visible {
      background: ${theme.colors.background.hover};
      outline: none;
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
    }
    & .description {
      color: ${theme.colors.text.secondary};
      font-size: ${theme.typography.fontSize.small};
    }
    & .copy {
      padding: ${theme.spacing.small.padding} ${theme.spacing.small.padding} 0 0;
    }
  `
}

function resultsTitleClass(theme) {
  return css`
    margin: 0;
    font-size: ${theme.typography.fontSize.medium};
    color: ${theme.colors.text.primary};
  `
}

/**
 * @param {{ kind?: string, target?: string, state?: object, close: () => void }} props
 */
export function NameHelperPanel({
  kind = 'person',
  target,
  state = workspace,
  close,
}) {
  const [prompt, setPrompt] = useState('')
  const [names, setNames] = useState([])
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const form = useRef(null)
  const theme = currentTheme.value

  // Start typing the description at once.
  useEffect(() => {
    const timer = setTimeout(
      () => form.current?.querySelector('textarea')?.focus(),
      0,
    )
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
          title="Generate (Ctrl+Enter)"
          >Generate<//
        >
      </div>
      ${error && html`<${Caption} role="alert">${error}<//>`}
      ${
        names.length > 0 &&
        html`<h3 class=${resultsTitleClass(theme)} id="name-helper-results">
            Generate Results
          </h3>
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
              return html`<li key=${n.name}>
                ${
                  canInsert
                    ? html`<button
                        type="button"
                        class="entry"
                        aria-label=${`Insert ${n.name}`}
                        title=${`Insert ${n.name}`}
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
                      size="small"
                      icon="copy"
                      color="secondary"
                      aria-label=${`Copy the description of ${n.name}`}
                      onClick=${() => copy(n)}
                      >Copy description<//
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
