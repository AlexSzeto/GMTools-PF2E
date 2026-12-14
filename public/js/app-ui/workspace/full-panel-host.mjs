// Renders the open full-sized panel over the columns area.
import { html } from 'htm/preact'
import { useEffect } from 'preact/hooks'
import { styled } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { panelMenu } from './panel-menu.mjs'
import { useStore } from './store.mjs'
import { panels } from './panel-registry.mjs'

const Cover = styled('section')`
  grid-area: columns;
  position: relative;
  z-index: 10;
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: ${() => currentTheme.value.colors.background.page};
`

const TitleBar = styled('header')`
  display: flex;
  align-items: center;
  gap: ${() => currentTheme.value.spacing.medium.gap};
  padding: ${() => currentTheme.value.spacing.medium.padding}
    ${() => currentTheme.value.spacing.large.padding};
  border-bottom: 1px solid ${() => currentTheme.value.colors.border.secondary};
`

const Title = styled('h2')`
  flex: 1;
  font-size: ${() => currentTheme.value.typography.fontSize.large};
`

const Body = styled('div')`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: ${() => currentTheme.value.spacing.large.padding};
`

/**
 * @param {{ registry?: object }} props
 */
export function FullPanelHost({ registry = panels }) {
  useStore(registry.open)
  const panel = registry.fullPanel()

  useEffect(() => {
    if (!panel) return
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        registry.closePanel(panel.instanceId)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [panel?.instanceId])

  if (!panel) return null
  const definition = registry.getDefinition(panel.id)
  if (!definition) return null
  const Content = definition.component
  const close = () => registry.closePanel(panel.instanceId)
  return html`
    <${Cover}
      data-full-panel=${panel.id}
      onContextMenu=${(event) => panelMenu(event, close)}
    >
      <${TitleBar}>
        <${Title}>${panel.props.title ?? definition.title}<//>
        <${Button}
          size="small"
          icon="x"
          color="transparent"
          tooltip="Close (Escape)"
          onClick=${close}
        />
      <//>
      <${Body}>
        <${Content} ...${panel.props} close=${close} panel=${panel} />
      <//>
    <//>
  `
}
