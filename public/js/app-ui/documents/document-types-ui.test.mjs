import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { expectTooltip } from '../expect-tooltip.test-helper.mjs'
import { TooltipProvider } from '../../custom-ui/overlays/tooltip.mjs'
import { parseFrontMatter } from '../../shared/front-matter.mjs'
import { documentsFor } from './index.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'

/** Picks an item from a document column's actions menu. */
async function chooseAction(view, name) {
  fireEvent.click(await view.findByRole('button', { name: 'document actions' }))
  fireEvent.click(await view.findByRole('menuitem', { name }))
}

let files
let puts
let posts
let favoritePuts

function details(path) {
  const text = files[path]
  const { data } = parseFrontMatter(text)
  return {
    path,
    label: text.match(/^# (.+)$/m)?.[1] ?? path,
    type: data.type ?? null,
    aliases: [],
  }
}

beforeEach(() => {
  files = {
    'iga.md': '# Iga\n\nA dwarf priest.\n',
    'keep.md': '---\ntype: location\n---\n# Keep\n\nA ruin.\n',
  }
  puts = []
  posts = []
  favoritePuts = []
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
      const path = u.searchParams.get('path')
      if (u.pathname === '/api/campaign/documents/content') {
        if (init.method === 'PUT') {
          puts.push({ path, text: init.body })
          files[path] = init.body
          return Response.json(details(path))
        }
        return new Response(files[path], { status: 200 })
      }
      if (u.pathname === '/api/campaign/documents' && init.method === 'POST') {
        const body = JSON.parse(init.body)
        posts.push(body)
        const path = `${body.title.toLowerCase()}.md`
        files[path] = body.type
          ? `---\ntype: ${body.type}\n---\n# ${body.title}\n`
          : `# ${body.title}\n`
        return Response.json(details(path), { status: 201 })
      }
      if (
        u.pathname === '/api/campaign/session/favorites' &&
        init.method === 'PUT'
      ) {
        favoritePuts.push(JSON.parse(init.body))
        return new Response(init.body, { status: 200 })
      }
      return Response.json({}, { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function open(path, title) {
  const app = createWorkspace({ extensions: [documentsFor] })
  app.state.documents.value = ['iga.md', 'keep.md'].map(details)
  const view = render(
    html`<${TooltipProvider}><${WorkspaceShell} ...${app} load=${false} /><//>`,
  )
  app.state.openColumn({ kind: 'document', path }, { title })
  await chooseAction(view, /Edit$/)
  await view.findByLabelText('Name')
  return { ...app, view }
}

/** The type field in the open Edit details modal, looked up afresh. */
function currentTypeField() {
  const modal = document.querySelector('[data-document-details]')
  return modal && within(modal).queryByLabelText('Document type')
}

/** Opens Edit details for a document and waits for its type field. */
async function typeField(registry, path) {
  registry.openPanel('document-details', { path }, { key: path })
  await waitFor(() => expect(currentTypeField()).not.toBe(null))
  // Let the modal finish mounting before the field is used.
  await new Promise((resolve) => setTimeout(resolve, 0))
  return currentTypeField()
}

/** Types a type into the field, then leaves it. */
function typeType(field, value) {
  fireEvent.input(field, { target: { value } })
  fireEvent.focusOut(field)
}

describe('document name and type in the edit form', () => {
  test('name and type show only while editing, in their own row at the top', async () => {
    const app = createWorkspace({ extensions: [documentsFor] })
    app.state.documents.value = ['iga.md', 'keep.md'].map(details)
    const view = render(
      html`<${TooltipProvider}
        ><${WorkspaceShell} ...${app} load=${false}
      /><//>`,
    )
    app.state.openColumn(
      { kind: 'document', path: 'keep.md' },
      { title: 'Keep' },
    )
    await view.findByRole('button', { name: 'document actions' })
    expect(view.queryByLabelText('Name')).toBeNull()
    await chooseAction(view, /Edit$/)
    const name = await view.findByLabelText('Name')
    expect(name.value).toBe('Keep')
    const row = name.closest('[data-document-name]')
    // The actions are in the header, so the row starts the document.
    expect(row.parentElement.firstElementChild).toBe(row)
    expect(row.nextElementSibling.getAttribute('aria-label')).toBe(
      'Document markdown',
    )
    // The type sits beside the name.
    expect(within(row).getByLabelText('Document type').value).toBe('location')
    await chooseAction(view, /Done Editing$/)
    await waitFor(() => expect(view.queryByLabelText('Name')).toBeNull())
  })

  test('a new name sets the title on leaving the field, saves and shows in the editor', async () => {
    const { state, view } = await open('iga.md', 'Iga')
    const name = view.getByLabelText('Name')
    fireEvent.input(name, { target: { value: 'Iga the Bold' } })
    fireEvent.focusOut(name)
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].text).toBe('# Iga the Bold\n\nA dwarf priest.\n')
    await waitFor(() =>
      expect(view.getByLabelText('Document markdown').value).toBe(
        '# Iga the Bold\n\nA dwarf priest.\n',
      ),
    )
    expect(state.documents.value.find((d) => d.path === 'iga.md').label).toBe(
      'Iga the Bold',
    )
  })

  test('an empty name is refused', async () => {
    const { view } = await open('iga.md', 'Iga')
    const name = view.getByLabelText('Name')
    fireEvent.input(name, { target: { value: '  ' } })
    fireEvent.keyDown(name, { key: 'Enter' })
    await view.findByText('A name is needed.')
    expect(puts).toHaveLength(0)
  })
})

describe('document type typed in the edit form', () => {
  test('writes front matter on leaving the field and saves at once', async () => {
    const { view } = await open('iga.md', 'Iga')
    const field = view
      .getByLabelText('Name')
      .closest('[data-document-name]')
      .querySelector('input[id^="document-type-"]')
    typeType(field, 'Character')
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].text).toBe(
      '---\ntype: character\n---\n# Iga\n\nA dwarf priest.\n',
    )
  })
})

describe('document name and type in Edit details', () => {
  test('the Name renames the document', async () => {
    const { registry, state } = await open('keep.md', 'Keep')
    await typeField(registry, 'keep.md')
    // The modal loads the document's text; take the field once that is done,
    // as the field can be drawn again while it loads.
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 50))
    const modal = document.querySelector('[data-document-details]')
    const name = within(modal).getByLabelText('Name')
    expect(name.value).toBe('Keep')
    fireEvent.input(name, { target: { value: 'Old Keep' } })
    fireEvent.focusOut(name)
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].text).toBe(
      '---\ntype: location\n---\n# Old Keep\n\nA ruin.\n',
    )
    await waitFor(() =>
      expect(
        state.documents.value.find((d) => d.path === 'keep.md').label,
      ).toBe('Old Keep'),
    )
  })

  test('the Delete row stands apart by the title’s margin', async () => {
    const { registry } = await open('keep.md', 'Keep')
    await typeField(registry, 'keep.md')
    const modal = document.querySelector('[data-document-details]')
    const row = within(modal)
      .getByText('Delete')
      .closest('[data-modal-actions]')
    expect(row.style.marginTop).toBe('16px')
  })

  test('shows the type from the front matter', async () => {
    const { registry } = await open('keep.md', 'Keep')
    expect((await typeField(registry, 'keep.md')).value).toBe('location')
  })

  test('typing a type writes front matter on leaving the field, saves at once and regroups the document', async () => {
    const { state, registry, view } = await open('iga.md', 'Iga')
    const field = await typeField(registry, 'iga.md')
    expect(field.value).toBe('')
    typeType(field, 'Character')
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].text).toBe(
      '---\ntype: character\n---\n# Iga\n\nA dwarf priest.\n',
    )
    await waitFor(() =>
      within(view.getByRole('list', { name: 'Characters' })).getByText('Iga'),
    )
    expect(state.documents.value.find((d) => d.path === 'iga.md').type).toBe(
      'character',
    )
  })

  test('emptying the type removes the front matter', async () => {
    const { registry } = await open('keep.md', 'Keep')
    typeType(await typeField(registry, 'keep.md'), '')
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].text).toBe('# Keep\n\nA ruin.\n')
  })
})

describe('favorite button', () => {
  test('the Favorite button adds and removes the open document from favorites', async () => {
    const { state, view } = await open('iga.md', 'Iga')
    const favorite = view.getByRole('button', { name: /Favorite$/ })
    expect(favorite.getAttribute('aria-pressed')).toBe('false')
    await expectTooltip(favorite, 'add to favorites')
    fireEvent.click(favorite)
    await waitFor(() => expect(favoritePuts).toEqual([['iga.md']]))
    const pressed = view.getByRole('button', { name: /Favorite$/ })
    expect(pressed.getAttribute('aria-pressed')).toBe('true')
    await expectTooltip(pressed, 'remove from favorites')
    within(view.getByRole('list', { name: 'Favorites' })).getByText('Iga')
    fireEvent.click(pressed)
    await waitFor(() => expect(favoritePuts).toHaveLength(2))
    expect(state.favorites.value).toEqual([])
  })
})

describe('new document type', () => {
  test('a type picked in New document is sent and the document is grouped by it', async () => {
    const { state, registry, view } = await open('iga.md', 'Iga')
    registry.openPanel('new-document')
    fireEvent.input(await screen.findByLabelText('Title'), {
      target: { value: 'Odra' },
    })
    fireEvent.input(screen.getByLabelText('Type (optional)'), {
      target: { value: 'Character' },
    })
    fireEvent.click(screen.getByText('Create').closest('button'))
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toEqual({ title: 'Odra', type: 'character' })
    await waitFor(() =>
      within(view.getByRole('list', { name: 'Characters' })).getByText('Odra'),
    )
    expect(state.documents.value.find((d) => d.path === 'odra.md').type).toBe(
      'character',
    )
  })
})
