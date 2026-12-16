// A dropdown of the music types, for the Sound column's filter and the track
// details modal.
import { html } from 'htm/preact'
import { Select } from '../../custom-ui/io/select.mjs'
import { MUSIC_TYPES, MUSIC_TYPE_LABELS } from './sound-library.mjs'

/**
 * A dropdown of the music types. `value` '' is the first option: "All" in a
 * filter, "None" in a form.
 */
export function MusicTypeSelect({
  id,
  label,
  value,
  onChange,
  emptyLabel,
  widthScale = 'normal',
}) {
  return html`<${Select}
    label=${label}
    id=${id}
    size="small"
    widthScale=${widthScale}
    options=${[
      { label: emptyLabel, value: '' },
      ...MUSIC_TYPES.map((type) => ({
        label: MUSIC_TYPE_LABELS[type],
        value: type,
      })),
    ]}
    value=${value}
    onChange=${(e) => onChange(e.target.value)}
  />`
}
