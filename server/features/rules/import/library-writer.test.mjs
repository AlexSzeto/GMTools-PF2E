import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { entryText, writeLibrary } from './library-writer.mjs'

const report = {
  byKind: {},
  blocked: [],
  errors: [],
  warnings: [],
  unbound: [],
}
const spell = (id, name, extra = {}) => ({
  id,
  kind: 'spell',
  name,
  rank: 1,
  body: `${name} text`,
  source: { foundry: { pack: 'spells-srd', id: `F-${name}` } },
  ...extra,
})

let root
const file = (relative) => path.join(root, ...relative.split('/'))
const read = (relative) => fs.readFileSync(file(relative), 'utf8')
const exists = (relative) => fs.existsSync(file(relative))
const write = (entries, extra = {}) =>
  writeLibrary({ rulesRoot: root, entries, report, ref: 'abc', ...extra })

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'rules-writer-'))
})
afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

describe('writeLibrary', () => {
  it('writes one file per entry with a manifest and a report', () => {
    const result = write([spell('spell/fireball', 'Fireball')])
    expect(result.written).toBe(true)
    expect(JSON.parse(read('spell/fireball.json')).name).toBe('Fireball')
    const manifest = JSON.parse(read('_import/manifest.json'))
    expect(manifest.ref).toBe('abc')
    expect(manifest.files['spell/fireball.json'].foundry).toBe(
      'spells-srd/F-Fireball',
    )
    expect(read('_import/report.md')).toContain(
      '1 new, 0 updated, 0 unchanged.',
    )
  })

  it('lists creature items that match no item entry in the report', () => {
    write([spell('spell/fireball', 'Fireball')], {
      report: {
        ...report,
        items: { total: 4, matched: 3, unmatched: [['Rock', 2]] },
        itemTraits: [['clockwork', 2]],
      },
    })
    const text = read('_import/report.md')
    expect(text).toContain('- clockwork (2)')
    expect(text).toContain('3 of 4 items carried by creatures (75%)')
    expect(text).toContain('- Rock (2)')
  })

  it('replaces a file nobody edited', () => {
    write([spell('spell/fireball', 'Fireball')])
    const result = write([
      spell('spell/fireball', 'Fireball', { body: 'New text' }),
    ])
    expect(result.changes.updated).toEqual(['spell/fireball'])
    expect(JSON.parse(read('spell/fireball.json')).body).toBe('New text')
  })

  it('keeps a hand edit and writes Foundry’s version beside it', () => {
    write([spell('spell/fireball', 'Fireball')])
    fs.writeFileSync(
      file('spell/fireball.json'),
      read('spell/fireball.json').replace('Fireball text', 'Mine'),
    )
    const result = write([
      spell('spell/fireball', 'Fireball', { body: 'New text' }),
    ])
    expect(result.changes.keptEdits).toEqual(['spell/fireball'])
    expect(JSON.parse(read('spell/fireball.json')).body).toBe('Mine')
    expect(JSON.parse(read('spell/fireball.foundry.json')).body).toBe(
      'New text',
    )
    // Still an edit on the next import, even though the manifest changed.
    expect(
      write([spell('spell/fireball', 'Fireball', { body: 'Newer' })]).changes
        .keptEdits,
    ).toEqual(['spell/fireball'])
    expect(read('_import/report.md')).toContain('- spell/fireball')
  })

  it('removes the Foundry version once the edit is undone', () => {
    write([spell('spell/fireball', 'Fireball')])
    fs.writeFileSync(file('spell/fireball.json'), 'edited')
    write([spell('spell/fireball', 'Fireball')])
    expect(exists('spell/fireball.foundry.json')).toBe(true)
    fs.writeFileSync(
      file('spell/fireball.json'),
      entryText(spell('spell/fireball', 'Fireball')),
    )
    write([spell('spell/fireball', 'Fireball')])
    expect(exists('spell/fireball.foundry.json')).toBe(false)
  })

  it('never touches a homebrew file at the same id', () => {
    fs.mkdirSync(file('spell'), { recursive: true })
    fs.writeFileSync(file('spell/fireball.json'), '{"homebrew":true}')
    const result = write([spell('spell/fireball', 'Fireball')])
    expect(result.changes.keptEdits).toEqual(['spell/fireball'])
    expect(read('spell/fireball.json')).toBe('{"homebrew":true}')
  })

  it('keeps entries Foundry no longer has', () => {
    write([spell('spell/fireball', 'Fireball'), spell('spell/gone', 'Gone')])
    const result = write([spell('spell/fireball', 'Fireball')])
    expect(result.changes.removed).toEqual(['spell/gone'])
    expect(exists('spell/gone.json')).toBe(true)
    // Reported once, and still remembered afterwards.
    expect(
      write([spell('spell/fireball', 'Fireball')]).changes.removed,
    ).toEqual([])
    expect(
      JSON.parse(read('_import/manifest.json')).files['spell/gone.json']
        .removed,
    ).toBe(true)
  })

  it('follows a rename with an alias and removes the old unedited file', () => {
    write([
      spell('spell/old-name', 'Old Name', {
        source: { foundry: { pack: 'spells-srd', id: 'X' } },
      }),
    ])
    const result = write([
      spell('spell/new-name', 'New Name', {
        source: { foundry: { pack: 'spells-srd', id: 'X' } },
      }),
    ])
    expect(result.changes.renamed).toEqual([
      { from: 'spell/old-name', to: 'spell/new-name' },
    ])
    expect(exists('spell/old-name.json')).toBe(false)
    expect(JSON.parse(read('_import/aliases.json'))).toEqual({
      'spell/old-name': 'spell/new-name',
    })
  })

  it('writes nothing on a dry run or when the import is blocked', () => {
    expect(
      write([spell('spell/fireball', 'Fireball')], { dryRun: true }).written,
    ).toBe(false)
    const blocked = writeLibrary({
      rulesRoot: root,
      entries: [spell('spell/fireball', 'Fireball')],
      report: {
        ...report,
        blocked: [{ id: 'spell/fireball', problem: 'x', detail: 'y' }],
      },
      ref: 'abc',
    })
    expect(blocked.written).toBe(false)
    expect(blocked.reportText).toContain('Not written')
    expect(exists('spell/fireball.json')).toBe(false)
  })
})
