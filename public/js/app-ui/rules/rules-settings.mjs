// The Rules library section of Settings: whether the library is imported,
// how many entries of each kind it holds, which Foundry pf2e commit it came
// from, how to import it, and the credit the data asks for.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { Caption, VerticalLayout } from '../../custom-ui/themed-base.mjs'
import { ENTRY_KINDS, KIND_LABELS } from '../../shared/rules-format.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { fetchRulesStatus } from './rules-api.mjs'

/** "spell: 1,520, condition: 43" as plain words. */
export function kindCounts(kinds = {}) {
  return ENTRY_KINDS.filter((kind) => kinds[kind])
    .map((kind) => `${kinds[kind].toLocaleString()} ${KIND_LABELS[kind]}`)
    .join(', ')
}

/** What Settings says before the library is imported. */
export const NOT_IMPORTED =
  'The rules library is not imported yet. On the server, run ' +
  'npm run rules:import. It reads the Foundry pf2e data and writes one ' +
  'JSON file per entry to the folder set as rules.rulesRoot in ' +
  'server/config.json.'

/** The credit the rules data asks for. */
export const CREDIT =
  'Rules text comes from the Foundry VTT pf2e system (Apache 2.0) and is ' +
  "Paizo's, used under the ORC License and the Open Game License. This " +
  "tool uses trademarks and copyrights owned by Paizo Inc. under Paizo's " +
  'Community Use Policy. It is not published, endorsed, or specifically ' +
  'approved by Paizo.'

/** Where and when the library was imported, and how to update it. */
export function importText({ ref, importedAt }) {
  const from = ref ? ` from Foundry pf2e ${ref.slice(0, 10)}` : ''
  const when = importedAt ? ` on ${new Date(importedAt).toLocaleString()}` : ''
  return (
    `Imported${from}${when}. Run npm run rules:import again to update it; ` +
    'entries you edited by hand are kept.'
  )
}

export function RulesSettings({ load = fetchRulesStatus }) {
  const [state, setState] = useState({ data: null, error: null })

  useEffect(() => {
    let live = true
    load()
      .then((data) => live && setState({ data, error: null }))
      .catch((error) => live && setState({ data: null, error }))
    return () => {
      live = false
    }
  }, [load])

  const { data, error } = state
  return html`<${VerticalLayout} gap="small" data-rules-settings>
    <${ErrorPanel} error=${error} />
    ${!data && !error && html`<${Caption}>Loading…<//>`}
    ${
      data?.loading &&
      html`<${Caption} data-rules-status>The rules library is loading.<//>`
    }
    ${
      data &&
      !data.loading &&
      !data.imported &&
      html`<${Caption} data-rules-status>${NOT_IMPORTED}<//>`
    }
    ${
      data &&
      !data.loading &&
      data.imported &&
      html`<${Caption} data-rules-status
        >${`${data.entries.toLocaleString()} entries: ${kindCounts(data.kinds)}.`}<//
      >`
    }
    ${
      data?.imported &&
      (data.ref || data.importedAt) &&
      html`<${Caption} data-rules-import>${importText(data)}<//>`
    }
    <${Caption} data-rules-credit>${CREDIT}<//>
  <//>`
}
