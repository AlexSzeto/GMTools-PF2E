// The Campaigns modal: every campaign in the campaigns folder as a table
// (docs/list-conventions.md). A click on a row switches to it, which loads
// the page again; the name and description edit in place; the last row
// adds one. Campaigns are not reordered or deleted here. Opened by the
// campaign name in the top menu.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { Caption, VerticalLayout } from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { ItemTable } from './item-table.mjs'
import { switchAndReload } from './leave-workspace.mjs'
import { workspace } from './workspace-state.mjs'

async function failure(res) {
  const body = await res.json().catch(() => ({}))
  return new Error(body.error ?? `${res.status} ${res.statusText}`)
}

async function send(url, method, body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw await failure(res)
  return res.json()
}

/** `{ campaigns: [{ id, name, description }], current }`. */
export async function fetchCampaigns() {
  const res = await fetch('/api/campaigns')
  if (!res.ok) throw await failure(res)
  return res.json()
}

/** Saves a campaign's name and description, making it when it is new. */
export function saveCampaign(item, { name, description }) {
  return item.id
    ? send(`/api/campaigns/${encodeURIComponent(item.id)}`, 'PUT', {
        name,
        description,
      })
    : send('/api/campaigns', 'POST', { name, description })
}

/** Makes `id` the campaign DM Tools loads. */
export function selectCampaign(id) {
  return send('/api/campaigns/current', 'PUT', { id })
}

/** The table's columns: the name, then the description. */
const FIELDS = [
  { key: 'name', heading: 'Campaign', required: true },
  { key: 'description', heading: 'Description', width: 'minmax(0, 2fr)' },
]

/**
 * @param {{ state?: object, switchTo?: (id: string) => Promise<void> }} props
 *   `switchTo` defaults to saving the workspace, switching and reloading
 */
export function CampaignsPanel({
  state = workspace,
  switchTo = (id) => switchAndReload(() => selectCampaign(id), { state }),
}) {
  const [items, setItems] = useState(null)
  const [current, setCurrent] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    fetchCampaigns()
      .then(({ campaigns, current }) => {
        setItems(campaigns)
        setCurrent(current)
      })
      .catch((err) => setError(err.message))
  }, [])

  const edit = async (item, key, value) => {
    try {
      const saved = await saveCampaign(item, {
        name: item.name,
        description: item.description ?? '',
        [key]: value,
      })
      setItems((list) => list.map((c) => (c.id === saved.id ? saved : c)))
      // The top menu shows the open campaign's name.
      if (saved.id === current && state.campaign.value)
        state.campaign.value = {
          ...state.campaign.value,
          name: saved.name,
          description: saved.description,
        }
      setError(null)
    } catch (err) {
      setError(`Could not save ${item.name}: ${err.message}`)
    }
  }

  const add = async (name) => {
    try {
      const saved = await saveCampaign({}, { name, description: '' })
      setItems((list) => [...list, saved])
      setError(null)
    } catch (err) {
      setError(`Could not add ${name}: ${err.message}`)
      throw err
    }
  }

  const switchCampaign = async (item) => {
    setError(null)
    try {
      await switchTo(item.id)
    } catch (err) {
      setError(`Could not switch to ${item.name}: ${err.message}`)
    }
  }

  if (items === null) {
    return html`<${VerticalLayout} gap="small">
      <${ErrorPanel} error=${error} />
      ${!error && html`<${Caption}>Loading the campaigns…<//>`}
    <//>`
  }
  return html`<${VerticalLayout} gap="small" data-campaigns-panel>
    <${ErrorPanel} error=${error} />
    <${ItemTable}
      label="Campaigns"
      items=${items}
      current=${current}
      fields=${FIELDS}
      onActivate=${switchCampaign}
      activateLabel=${(item) => `Switch to ${item.name}`}
      onEdit=${edit}
      onAdd=${add}
      addHint="New campaign"
    />
  <//>`
}
