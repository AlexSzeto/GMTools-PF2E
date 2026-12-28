// The Campaigns modal: every campaign in the campaigns folder, each a
// Name and Description form (Save, Revert), a new one added with Add
// campaign, and a switch to any other, which loads the page again on it.
// Opened by the campaign name in the top menu.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Textarea } from '../../custom-ui/io/textarea.mjs'
import { DynamicList } from '../../custom-ui/layout/dynamic-list.mjs'
import { showDialog } from '../../custom-ui/overlays/dialog.mjs'
import {
  Caption,
  HorizontalLayout,
  VerticalLayout,
} from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { formButtonStates, useFormRecord } from '../forms.mjs'
import { switchAndReload } from './leave-workspace.mjs'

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

/** One campaign's form (pattern B: Save, Revert; no Delete). */
function CampaignForm({ item, onSaved }) {
  const blank = { name: item.name ?? '', description: item.description ?? '' }
  const form = useFormRecord(blank)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const recorded = Boolean(item.id)
  const { saveEnabled, revertEnabled } = formButtonStates(recorded, form.dirty)
  const key = item.id ?? item._localId

  const save = async () => {
    setBusy(true)
    try {
      const saved = await saveCampaign(item, form.data)
      form.markSaved({ name: saved.name, description: saved.description })
      setError(null)
      onSaved(item, saved)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const revert = async () => {
    const choice = await showDialog(
      'Revert this campaign to its saved name and description?',
      'Revert',
      ['Revert', 'Cancel'],
    )
    if (choice === 'Revert') form.revert()
  }

  return html`<${VerticalLayout} gap="small" data-campaign-form=${key}>
    <${Input}
      id=${`campaign-name-${key}`}
      label="Name"
      size="small"
      widthScale="full"
      value=${form.data.name}
      onInput=${(e) => form.set({ name: e.target.value })}
    />
    <${Textarea}
      id=${`campaign-description-${key}`}
      label="Description"
      size="small"
      widthScale="full"
      rows=${3}
      value=${form.data.description}
      onInput=${(e) => form.set({ description: e.target.value })}
    />
    <${ErrorPanel} error=${error} />
    <${HorizontalLayout} gap="small" justifyContent="flex-end">
      <${Button}
        size="small"
        color="primary"
        icon="save"
        disabled=${!saveEnabled || busy}
        onClick=${save}
        >${recorded ? 'Save' : 'Create'}<//
      >
      <${Button}
        size="small"
        icon="undo"
        disabled=${!revertEnabled || busy}
        onClick=${revert}
        >Revert<//
      >
    <//>
  <//>`
}

/**
 * @param {{ close?: () => void, switchTo?: (id: string) => Promise<void> }} props
 *   `switchTo` defaults to saving the workspace, switching and reloading
 */
export function CampaignsPanel({
  switchTo = (id) => switchAndReload(() => selectCampaign(id)),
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

  const replace = (item, saved) =>
    setItems((list) => list.map((c) => (c === item ? saved : c)))

  const switchCampaign = async (item) => {
    if (!item.id || item.id === current) return
    setError(null)
    try {
      await switchTo(item.id)
    } catch (err) {
      setError(`Could not switch to ${item.name}: ${err.message}`)
    }
  }

  const remove = async (item) => {
    if (!item.id) {
      setItems((list) => list.filter((c) => c !== item))
      return
    }
    await showDialog(
      `DM Tools does not delete campaigns. To remove ${item.name}, delete its folder, ${item.id}, from the campaigns folder by hand.`,
      'Delete campaign',
    )
  }

  if (items === null) {
    return html`<${VerticalLayout} gap="small">
      <${ErrorPanel} error=${error} />
      ${!error && html`<${Caption}>Loading the campaigns…<//>`}
    <//>`
  }
  return html`<${VerticalLayout} gap="medium" data-campaigns-panel>
    <${Caption}
      >Switching loads the page again on the chosen campaign. A new campaign is
      a new folder in the campaigns folder.<//
    >
    <${ErrorPanel} error=${error} />
    <${DynamicList}
      items=${items}
      getTitle=${(item) =>
        `${item.name || 'New campaign'}${item.id && item.id === current ? ' (current)' : ''}`}
      renderItem=${(item) =>
        html`<${CampaignForm} item=${item} onSaved=${replace} />`}
      createItem=${() => ({
        _localId: String(Date.now()),
        name: '',
        description: '',
      })}
      onChange=${setItems}
      addLabel="Add campaign"
      showDragButton=${false}
      onDelete=${remove}
      headerActions=${[
        {
          icon: 'arrow-right',
          title: 'Switch to this campaign',
          onClick: (item) => switchCampaign(item),
        },
      ]}
    />
  <//>`
}
