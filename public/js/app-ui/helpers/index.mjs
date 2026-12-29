// Writing helpers: the helper menu in markdown editors and the helpers in it.
import { html } from 'htm/preact'
import { panels } from '../workspace/panel-registry.mjs'
import { registerShortcut } from '../workspace/shortcuts.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import { registerHelper } from './helper-registry.mjs'
import { AudioHelperPanel } from './audio-helper-panel.mjs'
import { ImageHelperPanel } from './image-helper-panel.mjs'
import { LinkHelperPanel } from './link-helper-panel.mjs'
import { NameLinkingPanel } from './name-linking-panel.mjs'
import { NAME_KINDS, NameHelperPanel } from './name-helper-panel.mjs'
import { openGenerationColumn } from '../image-generation/index.mjs'
import { editorPath, editorSelection } from './editor-targets.mjs'

/** The image subtype that suits a document type, or '' for none. */
export const SUBTYPE_BY_DOCUMENT_TYPE = {
  character: 'portrait',
  location: 'location',
  item: 'item',
}

/**
 * Registers the writing helpers and their panels for a workspace.
 *
 * @param {{ state?: object, registry?: object }} [deps]
 */
export function helpersFor({ state = workspace, registry = panels } = {}) {
  const NamePanel = (props) =>
    html`<${NameHelperPanel} state=${state} ...${props} />`

  registry.registerPanel({
    id: 'name-helper',
    title: 'Names',
    kind: 'modal',
    icon: 'sparkles',
    width: '480px',
    component: NamePanel,
  })

  registry.registerPanel({
    id: 'image-helper',
    title: 'Insert Image',
    kind: 'modal',
    icon: 'image',
    width: '640px',
    component: (props) =>
      html`<${ImageHelperPanel}
        state=${state}
        onGenerate=${(editor) =>
          openGenerationColumn(state, {
            subtype: '',
            context: { editor, path: editorPath(editor) },
          })}
        ...${props}
      />`,
  })

  registry.registerPanel({
    id: 'audio-helper',
    title: 'Insert Audio',
    kind: 'modal',
    icon: 'music',
    width: '640px',
    component: (props) =>
      html`<${AudioHelperPanel}
        state=${state}
        onGenerate=${(editor) =>
          openGenerationColumn(state, {
            subtype: 'exploration',
            context: { editor, path: editorPath(editor) },
          })}
        ...${props}
      />`,
  })

  registry.registerPanel({
    id: 'link-helper',
    title: 'Link to Document',
    kind: 'modal',
    icon: 'link',
    width: '480px',
    component: LinkHelperPanel,
  })

  registry.registerPanel({
    id: 'name-linking',
    title: 'Link Known Names',
    kind: 'modal',
    icon: 'link',
    width: '560px',
    component: (props) =>
      html`<${NameLinkingPanel} state=${state} ...${props} />`,
  })

  for (const kind of NAME_KINDS) {
    registerHelper({
      id: `name-${kind.id}`,
      label: `${kind.label} name…`,
      icon: kind.icon,
      run: ({ editor, registry: panelRegistry = registry }) =>
        panelRegistry.openPanel('name-helper', {
          kind: kind.id,
          title: `${kind.label} Names`,
          target: editor,
          // Text selected in the editor becomes the description.
          prompt: editorSelection(editor).trim(),
        }),
    })
  }

  registerHelper({
    id: 'insert-image',
    label: 'Insert Image…',
    icon: 'image',
    // The name helpers above, the image and link helpers below.
    dividerBefore: true,
    run: ({ editor, registry: panelRegistry = registry }) =>
      panelRegistry.openPanel('image-helper', {
        target: editor,
        // Text selected in the editor starts the filter.
        query: editorSelection(editor).trim(),
      }),
  })

  registerHelper({
    id: 'insert-audio',
    label: 'Insert Audio…',
    icon: 'music',
    run: ({ editor, registry: panelRegistry = registry }) =>
      panelRegistry.openPanel('audio-helper', {
        target: editor,
        query: editorSelection(editor).trim(),
      }),
  })

  registerHelper({
    id: 'generate-image',
    label: 'Generate Image…',
    icon: 'sparkles',
    run: ({ editor }) => {
      const path = editorPath(editor)
      const type = state.documents.value.find((doc) => doc.path === path)?.type
      openGenerationColumn(state, {
        // Text selected in the editor becomes the prompt.
        prompt: editorSelection(editor).trim(),
        subtype: SUBTYPE_BY_DOCUMENT_TYPE[type] ?? '',
        context: { editor, path },
      })
    },
  })

  registerHelper({
    id: 'link-document',
    label: 'Link to Document…',
    icon: 'link',
    run: ({ editor, registry: panelRegistry = registry }) =>
      panelRegistry.openPanel('link-helper', {
        target: editor,
        query: editorSelection(editor).trim(),
      }),
  })

  registerShortcut({
    id: 'helpers',
    keys: 'Ctrl+Space',
    description: 'Writing helpers at the cursor, while editing',
  })
  registerShortcut({
    id: 'helpers-right-click',
    keys: 'Right-click in an editor',
    description: 'The same writing helpers',
  })
  return { state, registry }
}
