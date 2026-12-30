import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createCampaignService } from '../campaign/service.mjs'
import { createImageLibraryService } from './service.mjs'
import { createImagesRouter } from './router.mjs'

describe('image library routes', () => {
  let root
  let app
  let campaign
  let images
  let dataPath

  const writeData = (data, indent = 2) =>
    fs.writeFileSync(dataPath, JSON.stringify(data, null, indent) + '\n')
  const readData = () => JSON.parse(fs.readFileSync(dataPath, 'utf8'))

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'campaigns-'))
    campaign = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => 'shadow-of-ashes',
    })
    campaign.ensureFolder()
    images = campaign.folderFor('images')
    dataPath = path.join(campaign.getFolder(), 'data.json')
    for (const file of [
      'portrait-zekie.png',
      'npc-merchant.jpg',
      'location-bazaar.jpg',
      'battlemap-caverns.jpg',
      'sunset.webp',
    ]) {
      fs.writeFileSync(path.join(images, file), 'img')
    }
    fs.mkdirSync(path.join(images, 'maps'))
    fs.writeFileSync(path.join(images, 'maps', 'keep floor.png'), 'img')
    writeData({
      id: 'shadow-of-ashes',
      name: 'Shadow of Ashes',
      cards: [{ name: 'Dagon' }],
      images: [
        { label: 'Zekie', path: 'portrait-zekie.png', tags: ['Portrait'] },
        { label: 'NPC merchant', path: 'npc-merchant.jpg' },
        {
          label: 'Bazaar',
          path: 'location-bazaar.jpg',
          tags: [],
          entry: { path: 'location-bazaar.jpg' },
        },
        { label: 'Gone', path: 'deleted.png', tags: [] },
      ],
    })
    app = express()
    app.use(express.json())
    app.use(
      createImagesRouter({
        service: createImageLibraryService({ campaign }),
      }),
    )
  })

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  test('lists every image file with its details and a subtype', async () => {
    const res = await request(app).get('/api/campaign/images')
    expect(res.status).toBe(200)
    expect(res.body).toEqual([
      {
        path: 'battlemap-caverns.jpg',
        name: 'battlemap-caverns',
        label: 'Battlemap Caverns',
        subtype: 'map',
        tags: [],
        prompt: '',
      },
      {
        path: 'location-bazaar.jpg',
        name: 'location-bazaar',
        label: 'Bazaar',
        subtype: 'location',
        tags: [],
        prompt: '',
      },
      {
        path: 'maps/keep floor.png',
        name: 'keep floor',
        label: 'Keep Floor',
        subtype: '',
        tags: [],
        prompt: '',
      },
      {
        path: 'npc-merchant.jpg',
        name: 'npc-merchant',
        label: 'NPC merchant',
        subtype: 'portrait',
        tags: [],
        prompt: '',
      },
      {
        path: 'portrait-zekie.png',
        name: 'portrait-zekie',
        label: 'Zekie',
        subtype: 'portrait',
        tags: ['portrait'],
        prompt: '',
      },
      {
        path: 'sunset.webp',
        name: 'sunset',
        label: 'Sunset',
        subtype: '',
        tags: [],
        prompt: '',
      },
    ])
  })

  test('an unreadable data.json still lists the files', async () => {
    fs.writeFileSync(dataPath, '{ broken')
    const res = await request(app).get('/api/campaign/images')
    expect(res.status).toBe(200)
    expect(res.body.map((image) => image.label)).toContain('Portrait Zekie')
  })

  test('saving details changes only that image entry', async () => {
    const res = await request(app)
      .put('/api/campaign/images/details')
      .query({ path: 'location-bazaar.jpg' })
      .send({
        label: '  Night Bazaar ',
        subtype: 'location',
        tags: ['Market', 'night', 'market', ' '],
      })
    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      path: 'location-bazaar.jpg',
      name: 'location-bazaar',
      label: 'Night Bazaar',
      subtype: 'location',
      tags: ['market', 'night'],
      prompt: '',
    })
    const data = readData()
    expect(data.cards).toEqual([{ name: 'Dagon' }])
    expect(data.images).toHaveLength(4)
    expect(data.images[2]).toEqual({
      label: 'Night Bazaar',
      path: 'location-bazaar.jpg',
      tags: ['market', 'night'],
      subtype: 'location',
      entry: { path: 'location-bazaar.jpg' },
    })
    expect(data.images[3].label).toBe('Gone')
  })

  test('deleting an image takes it out of the library and moves its file', async () => {
    const res = await request(app)
      .delete('/api/campaign/images')
      .query({ path: 'portrait-zekie.png' })
    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      path: 'portrait-zekie.png',
      movedTo: 'deleted/images/portrait-zekie.png',
    })
    // The library lists files, so the image is gone only once the file is.
    const list = await request(app).get('/api/campaign/images')
    expect(list.body.map((image) => image.path)).not.toContain(
      'portrait-zekie.png',
    )
    expect(fs.existsSync(path.join(images, 'portrait-zekie.png'))).toBe(false)
    expect(
      fs.existsSync(
        path.join(
          campaign.getFolder(),
          'deleted',
          'images',
          'portrait-zekie.png',
        ),
      ),
    ).toBe(true)
    // Its entry goes; the other entries and data.json's other lists stay.
    const data = readData()
    expect(data.images.map((entry) => entry.label)).toEqual([
      'NPC merchant',
      'Bazaar',
      'Gone',
    ])
    expect(data.cards).toEqual([{ name: 'Dagon' }])
  })

  test('an image deleted twice under one name keeps both files', async () => {
    await request(app)
      .delete('/api/campaign/images')
      .query({ path: 'portrait-zekie.png' })
    fs.writeFileSync(path.join(images, 'portrait-zekie.png'), 'second')
    const res = await request(app)
      .delete('/api/campaign/images')
      .query({ path: 'portrait-zekie.png' })
    expect(res.body.movedTo).toBe('deleted/images/portrait-zekie-2.png')
    const deleted = path.join(campaign.getFolder(), 'deleted', 'images')
    expect(fs.readdirSync(deleted).sort()).toEqual([
      'portrait-zekie-2.png',
      'portrait-zekie.png',
    ])
  })

  test('deleting a missing image is a 404', async () => {
    const res = await request(app)
      .delete('/api/campaign/images')
      .query({ path: 'nowhere.png' })
    expect(res.status).toBe(404)
  })

  test('a path outside images/ cannot be deleted', async () => {
    const res = await request(app)
      .delete('/api/campaign/images')
      .query({ path: '../data.json' })
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(fs.existsSync(path.join(campaign.getFolder(), 'data.json'))).toBe(
      true,
    )
  })

  test('saving details keeps the stored prompt', async () => {
    const data = readData()
    data.images[2].prompt = 'A busy bazaar at dusk'
    writeData(data)
    const res = await request(app)
      .put('/api/campaign/images/details')
      .query({ path: 'location-bazaar.jpg' })
      .send({ label: 'Bazaar', subtype: 'location', tags: [] })
    expect(res.status).toBe(200)
    expect(res.body.prompt).toBe('A busy bazaar at dusk')
    expect(readData().images[2].prompt).toBe('A busy bazaar at dusk')
  })

  test('saving details of an image with no entry adds one', async () => {
    const res = await request(app)
      .put('/api/campaign/images/details')
      .query({ path: 'maps/keep floor.png' })
      .send({ subtype: 'map', tags: ['keep'] })
    expect(res.status).toBe(200)
    expect(res.body.label).toBe('Keep Floor')
    expect(readData().images.at(-1)).toEqual({
      label: 'Keep Floor',
      path: 'maps/keep floor.png',
      tags: ['keep'],
      subtype: 'map',
    })
  })

  test('details keep the file’s indentation', async () => {
    writeData({ images: [] }, 4)
    await request(app)
      .put('/api/campaign/images/details')
      .query({ path: 'sunset.webp' })
      .send({ label: 'Sunset' })
    const text = fs.readFileSync(dataPath, 'utf8')
    expect(text).toMatch(/^\{\n {4}"images"/)
    expect(text.endsWith('\n')).toBe(true)
  })

  test('details are validated', async () => {
    const put = (body, imagePath = 'sunset.webp') =>
      request(app)
        .put('/api/campaign/images/details')
        .query({ path: imagePath })
        .send(body)
    expect((await put({ subtype: 'monster' })).status).toBe(400)
    expect((await put({ tags: 'portrait' })).status).toBe(400)
    expect((await put({ color: 'red' })).status).toBe(400)
    expect((await put({ label: 'x' }, 'missing.png')).status).toBe(404)
    expect((await put({ label: 'x' }, '../data.json')).status).toBe(400)
  })

  test('details are not saved over an unreadable data.json', async () => {
    fs.writeFileSync(dataPath, '{ broken')
    const res = await request(app)
      .put('/api/campaign/images/details')
      .query({ path: 'sunset.webp' })
      .send({ label: 'Sunset' })
    expect(res.status).toBe(500)
    expect(fs.readFileSync(dataPath, 'utf8')).toBe('{ broken')
  })

  test('uploads an image with its details', async () => {
    const res = await request(app)
      .post('/api/campaign/images')
      .query({
        name: 'Old Mill (night).JPG',
        label: 'The Old Mill',
        tags: 'mill, Night',
      })
      .set('Content-Type', 'image/jpeg')
      .send(Buffer.from('jpeg bytes'))
    expect(res.status).toBe(201)
    expect(res.body).toEqual({
      path: 'old-mill-night.jpg',
      name: 'old-mill-night',
      label: 'The Old Mill',
      subtype: '',
      tags: ['mill', 'night'],
      prompt: '',
    })
    expect(
      fs.readFileSync(path.join(images, 'old-mill-night.jpg'), 'utf8'),
    ).toBe('jpeg bytes')
    expect(readData().images.at(-1).path).toBe('old-mill-night.jpg')
  })

  test('an upload never replaces a file and guesses the subtype', async () => {
    const upload = () =>
      request(app)
        .post('/api/campaign/images')
        .query({ name: 'portrait-zekie.png' })
        .set('Content-Type', 'image/png')
        .send(Buffer.from('new'))
    const first = await upload()
    const second = await upload()
    expect(first.body.path).toBe('portrait-zekie-2.png')
    expect(second.body.path).toBe('portrait-zekie-3.png')
    expect(first.body.subtype).toBe('portrait')
    expect(first.body.label).toBe('Portrait Zekie 2')
    expect(
      fs.readFileSync(path.join(images, 'portrait-zekie.png'), 'utf8'),
    ).toBe('img')
  })

  test('uploads refuse other files, empty bodies and bad details', async () => {
    const post = (name, body, type = 'image/png', query = {}) =>
      request(app)
        .post('/api/campaign/images')
        .query({ name, ...query })
        .set('Content-Type', type)
        .send(body)
    expect((await post('notes.txt', Buffer.from('x'))).status).toBe(400)
    expect((await post('a.png', Buffer.alloc(0))).status).toBe(400)
    expect((await post('a.png', 'text', 'text/plain')).status).toBe(400)
    expect(
      (await post('a.png', Buffer.from('x'), 'image/png', { subtype: 'boss' }))
        .status,
    ).toBe(400)
    expect(fs.readdirSync(images)).not.toContain('a.png')
  })

  test('a replace puts new bytes in the file, keeps its details and keeps the old file', async () => {
    const res = await request(app)
      .put('/api/campaign/images/file')
      .query({ path: 'location-bazaar.jpg' })
      .set('Content-Type', 'image/jpeg')
      .send(Buffer.from('new picture'))
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({
      path: 'location-bazaar.jpg',
      label: 'Bazaar',
    })
    expect(
      fs.readFileSync(path.join(images, 'location-bazaar.jpg'), 'utf8'),
    ).toBe('new picture')
    const kept = path.join(
      campaign.getFolder(),
      'deleted',
      'images',
      'location-bazaar.jpg',
    )
    expect(fs.readFileSync(kept, 'utf8')).toBe('img')
    expect(
      readData().images.find((e) => e.path === 'location-bazaar.jpg').label,
    ).toBe('Bazaar')
  })

  test('a replace needs an existing image and a body', async () => {
    const missing = await request(app)
      .put('/api/campaign/images/file')
      .query({ path: 'nowhere.jpg' })
      .set('Content-Type', 'image/jpeg')
      .send(Buffer.from('x'))
    expect(missing.status).toBe(404)
    const empty = await request(app)
      .put('/api/campaign/images/file')
      .query({ path: 'location-bazaar.jpg' })
      .set('Content-Type', 'image/jpeg')
      .send(Buffer.alloc(0))
    expect(empty.status).toBe(400)
    expect(
      fs.readFileSync(path.join(images, 'location-bazaar.jpg'), 'utf8'),
    ).toBe('img')
  })
})
