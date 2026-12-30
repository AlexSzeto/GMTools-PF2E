// Settings' Theme choice: light, dark or parchment. The choice is the
// browser's (custom-ui keeps it in the `theme` cookie), so each browser keeps
// its own. While Parchment shows, a temporary Heading Font field under it
// switches Parchment's heading font among the candidates on trial.
import { html } from 'htm/preact'
import { useEffect, useState } from 'preact/hooks'
import { Select } from '../../custom-ui/io/select.mjs'
import { currentTheme, setTheme } from '../../custom-ui/theme.mjs'
import { VerticalLayout } from '../../custom-ui/themed-base.mjs'
import {
  HEADING_FONT_CHOICES,
  THEME_CHOICES,
  parchmentHeadingFont,
  setParchmentHeadingFont,
} from './parchment-theme.mjs'

/** The Theme field: switches the whole app as soon as one is picked. */
export function ThemeSettings() {
  const [theme, setCurrent] = useState(currentTheme.value)
  useEffect(() => currentTheme.subscribe(setCurrent), [])
  return html`<${VerticalLayout} gap="small">
    <${Select}
      id="settings-theme"
      label="Theme"
      size="small"
      widthScale="normal"
      options=${THEME_CHOICES}
      value=${theme.name}
      onChange=${(e) => setTheme(e.target.value)}
    />
    ${
      theme.name === 'parchment' &&
      html`<${Select}
        id="settings-heading-font"
        label="Heading Font"
        size="small"
        widthScale="normal"
        options=${HEADING_FONT_CHOICES}
        value=${parchmentHeadingFont()}
        onChange=${(e) => setParchmentHeadingFont(e.target.value)}
      />`
    }
  <//>`
}
