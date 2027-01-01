/**
 * Scrolling item lists keep a gap before the scroll bar.
 *
 * A list that scrolls inside its own box in a panel or modal takes its
 * scrolling style from `scrollingList(theme)` (`app-ui/scroll-list.mjs`),
 * which keeps a small right padding between the rightmost items and the
 * scroll bar (Alex, 2026-12-31). This scans every non-test module under
 * public/js/app-ui and fails on an `overflow: auto` or `overflow-y: auto`
 * (or `scroll`) written into a style by hand, outside the containers below
 * that are not item lists.
 */
import { describe, test, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = join(process.cwd(), 'public', 'js', 'app-ui')

/**
 * Modules whose scrolling box is not an item list, each with why. Add one
 * only when that is true; a list of items uses `scrollingList`.
 */
const NOT_A_LIST = {
  'scroll-list.mjs': 'the shared style itself',
  'workspace/columns.mjs': 'a column body, padded content',
  'workspace/card-grid.mjs': 'a grid card body, padded content',
  'workspace/full-panel-host.mjs': 'a full panel body, padded content',
  'workspace/floating-panel-host.mjs': 'a floating panel body',
  'workspace/popup-panel.mjs': 'the popup panel, padded content',
  'workspace/file-browser.mjs':
    'adds the same right padding itself, only while the list scrolls',
  'documents/history-panel.mjs': 'the version preview, a block of text',
  'map-editor/tile-edges-modal.mjs': 'the tile view, a canvas',
}

function sourceFiles(dir) {
  const files = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) files.push(...sourceFiles(path))
    else if (name.endsWith('.mjs') && !/\.test(-helper)?\.mjs$/.test(name))
      files.push(path)
  }
  return files
}

const SCROLLS = /overflow(-y)?\s*:\s*(auto|scroll)/

describe('scrolling item lists', () => {
  test('use scrollingList, outside the containers that are not lists', () => {
    const found = []
    for (const file of sourceFiles(ROOT)) {
      const name = relative(ROOT, file).replaceAll('\\', '/')
      if (name in NOT_A_LIST) continue
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (SCROLLS.test(line)) found.push(`${name}:${i + 1}: ${line.trim()}`)
        })
    }
    expect(found).toEqual([])
  })

  test('every listed exception still scrolls, so the list stays current', () => {
    for (const name of Object.keys(NOT_A_LIST)) {
      expect(readFileSync(join(ROOT, name), 'utf8'), name).toMatch(SCROLLS)
    }
  })
})
