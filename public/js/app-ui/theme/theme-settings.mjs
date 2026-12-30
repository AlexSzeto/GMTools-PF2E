// Settings' Theme choice: light, dark or parchment. The choice is the
// browser's (custom-ui keeps it in the `theme` cookie), so each browser keeps
// its own.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { Select } from '../../custom-ui/io/select.mjs'
import { currentTheme, setTheme } from '../../custom-ui/theme.mjs'
import { THEME_CHOICES } from './parchment-theme.mjs'

/** The Theme field: switches the whole app as soon as one is picked. */
export function ThemeSettings() {
  const [theme, setCurrent] = useState(currentTheme.value)
  useEffect(() => currentTheme.subscribe(setCurrent), [])
  return html`<${Select}
    id="settings-theme"
    label="Theme"
    size="small"
    widthScale="normal"
    options=${THEME_CHOICES}
    value=${theme.name}
    onChange=${(e) => setTheme(e.target.value)}
  />`
}
