// The name helper: a short prompt, about ten names with their meaning and
// description, and Insert (into the editor it came from) or Copy.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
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

/** Name kinds, in the order the chips show them. */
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
    width: 360px;
    max-width: 100%;
  `
}

function rowClass(theme) {
  return css`
    display: flex;
    flex-wrap: wrap;
    gap: ${theme.spacing.small.gap};
    align-items: flex-end;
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
      gap: 0 ${theme.spacing.small.gap};
      padding: ${theme.spacing.small.padding} ${theme.spacing.medium.padding};
      border-radius: ${theme.border.radius.small};
      background: ${theme.colors.background.secondary};
    }
    & strong {
      color: ${theme.colors.text.primary};
    }
    & .meaning {
      font-style: italic;
      color: ${theme.colors.text.secondary};
    }
    & .description {
      grid-column: 1 / -1;
      color: ${theme.colors.text.secondary};
      font-size: ${theme.typography.fontSize.small};
    }
    & .actions {
      display: flex;
      gap: ${theme.spacing.tiny.gap};
      grid-row: span 2;
      align-self: center;
    }
  `
}

/**
 * @param {{ kind?: string, target?: string, state?: object, close: () => void }} props
 */
export function NameHelperPanel({
  kind: startKind = 'person',
  target,
  state = workspace,
  close,
}) {
  const [kind, setKind] = useState(startKind)
  const [prompt, setPrompt] = useState('')
  const [names, setNames] = useState([])
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const theme = currentTheme.value

  useEffect(() => setKind(startKind), [startKind])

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

  const insert = (name) => {
    releaseEditor(target, 'name-helper')
    if (!insertIntoEditor(target, name)) {
      setError('The editor this helper came from is closed. Use Copy instead.')
      return
    }
    close()
  }

  const copy = async (name) => {
    if (await sendToClipboard(name)) {
      state.notify(`Copied ${name}`, { level: 'success' })
    }
  }

  const canInsert = Boolean(target) && hasEditor(target)
  const example = NAME_KINDS.find((k) => k.id === kind)?.example ?? ''

  return html`
    <form class=${panelClass(theme)} onSubmit=${generate}>
      <div class=${rowClass(theme)} role="radiogroup" aria-label="Kind of name">
        ${NAME_KINDS.map(
          (k) =>
            html`<${Button}
              key=${k.id}
              size="small"
              icon=${k.icon}
              color=${k.id === kind ? 'primary' : 'secondary'}
              role="radio"
              aria-checked=${k.id === kind}
              onClick=${() => setKind(k.id)}
              >${k.label}<//
            >`,
        )}
      </div>
      <div class=${rowClass(theme)}>
        <${Input}
          label="Describe the names"
          id="name-helper-prompt"
          widthScale="full"
          placeholder=${example}
          value=${prompt}
          autoFocus
          onInput=${(e) => setPrompt(e.target.value)}
        />
        <${Button}
          type="submit"
          icon="sparkles"
          disabled=${!prompt.trim() || busy}
          loading=${busy}
          >Generate<//
        >
      </div>
      ${error && html`<${Caption} role="alert">${error}<//>`}
      ${
        names.length > 0 &&
        html`<ul class=${resultsClass(theme)} aria-label="Names">
          ${names.map(
            (n) =>
              html`<li key=${n.name}>
                <span
                  ><strong>${n.name}</strong>${
                    n.meaning &&
                    html` <span class="meaning">${n.meaning}</span>`
                  }</span
                >
                <span class="actions">
                  ${
                    canInsert &&
                    html`<${Button}
                      size="small"
                      icon="plus"
                      color="primary"
                      aria-label=${`Insert ${n.name}`}
                      onClick=${() => insert(n.name)}
                      >Insert<//
                    >`
                  }
                  <${Button}
                    size="small"
                    icon="copy"
                    color="secondary"
                    aria-label=${`Copy ${n.name}`}
                    onClick=${() => copy(n.name)}
                  />
                </span>
                ${
                  n.description &&
                  html`<span class="description">${n.description}</span>`
                }
              </li>`,
          )}
        </ul>`
      }
    </form>
  `
}
