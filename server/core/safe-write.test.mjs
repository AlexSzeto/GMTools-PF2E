import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createFileQueue, writeFileAtomic } from './safe-write.mjs'

describe('writeFileAtomic', () => {
  let dir

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'safe-write-'))
  })

  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

  test('replaces the file with the new text and leaves no temp file', () => {
    const file = path.join(dir, 'doc.md')
    fs.writeFileSync(file, 'old')
    writeFileAtomic(file, 'new text\n')
    expect(fs.readFileSync(file, 'utf8')).toBe('new text\n')
    expect(fs.readdirSync(dir)).toEqual(['doc.md'])
  })

  test('creates a file that did not exist', () => {
    const file = path.join(dir, 'fresh.md')
    writeFileAtomic(file, 'hello')
    expect(fs.readFileSync(file, 'utf8')).toBe('hello')
  })

  test('a failed write keeps the old text and removes the temp file', () => {
    const file = path.join(dir, 'doc.md')
    fs.writeFileSync(file, 'old')
    const rename = vi.spyOn(fs, 'renameSync').mockImplementation(() => {
      throw new Error('disk full')
    })
    try {
      expect(() => writeFileAtomic(file, 'new')).toThrow('disk full')
    } finally {
      rename.mockRestore()
    }
    expect(fs.readFileSync(file, 'utf8')).toBe('old')
    expect(fs.readdirSync(dir)).toEqual(['doc.md'])
  })
})

describe('createFileQueue', () => {
  const tick = () => new Promise((resolve) => setTimeout(resolve, 5))

  test('runs tasks for one file one after another', async () => {
    const queue = createFileQueue()
    const events = []
    const task = (name) => async () => {
      events.push(`${name} start`)
      await tick()
      events.push(`${name} end`)
      return name
    }
    const results = await Promise.all([
      queue.run('/tmp/a.md', task('one')),
      queue.run('/tmp/a.md', task('two')),
    ])
    expect(results).toEqual(['one', 'two'])
    expect(events).toEqual(['one start', 'one end', 'two start', 'two end'])
  })

  test('runs tasks for different files side by side', async () => {
    const queue = createFileQueue()
    const events = []
    const task = (name) => async () => {
      events.push(`${name} start`)
      await tick()
      events.push(`${name} end`)
    }
    await Promise.all([
      queue.run('/tmp/a.md', task('a')),
      queue.run('/tmp/b.md', task('b')),
    ])
    expect(events.slice(0, 2)).toEqual(['a start', 'b start'])
  })

  test('a failed task rejects its caller but not the next task', async () => {
    const queue = createFileQueue()
    const failed = queue.run('/tmp/a.md', () => {
      throw new Error('boom')
    })
    const next = queue.run('/tmp/a.md', () => 'ok')
    await expect(failed).rejects.toThrow('boom')
    await expect(next).resolves.toBe('ok')
  })
})
