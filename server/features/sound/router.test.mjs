import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createCampaignService } from '../campaign/service.mjs'
import { createSoundLibraryService } from './service.mjs'
import { createSoundRouter } from './router.mjs'

describe('sound library routes', () => {
  let root
  let app
  let audio
  let dataPath
  let campaignFolder

  const writeData = (data, indent = 2) =>
    fs.writeFileSync(dataPath, JSON.stringify(data, null, indent) + '\n')
  const readData = () => JSON.parse(fs.readFileSync(dataPath, 'utf8'))

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'campaigns-'))
    const campaign = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => 'shadow-of-ashes',
    })
    campaign.ensureFolder()
    audio = campaign.folderFor('audio')
    campaignFolder = campaign.getFolder()
    dataPath = path.join(campaignFolder, 'data.json')
    for (const file of [
      'bgm-engarde-or-die.mp3',
      'verzog_catacombs-bgm.ogg',
      'rain.ogg',
      'notes.txt',
    ]) {
      fs.writeFileSync(path.join(audio, file), 'audio')
    }
    fs.mkdirSync(path.join(audio, 'night'))
    fs.writeFileSync(path.join(audio, 'night', 'boss-dagon.ogg'), 'audio')
    writeData({
      id: 'shadow-of-ashes',
      images: [{ label: 'Zekie', path: 'portrait-zekie.png' }],
      bgms: [
        {
          label: 'En Garde or Die',
          path: 'audio/bgm-engarde-or-die.mp3',
          note: 'kept',
        },
        { label: 'Gone', path: 'audio/deleted.mp3' },
      ],
      ambiences: [{ label: 'Rain', path: 'audio/rain.ogg' }],
    })
    app = express()
    app.use(express.json())
    app.use(
      createSoundRouter({ service: createSoundLibraryService({ campaign }) }),
    )
  })

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  test('serves the preview backgrounds it was given', async () => {
    const appearance = {
      previewBackgrounds: {
        types: { music: { light: '#fff', dark: '#000' } },
        categoryBrightness: { combat: 80 },
      },
    }
    const configured = express()
    configured.use(express.json())
    configured.use(
      createSoundRouter({
        service: createSoundLibraryService({
          campaign: createCampaignService({
            campaignsRoot: root,
            getCampaignId: () => 'shadow-of-ashes',
          }),
        }),
        appearance,
      }),
    )
    const res = await request(configured).get('/api/audio/appearance')
    expect(res.status).toBe(200)
    expect(res.body).toEqual(appearance)
  })

  test('deleting a track takes it out of the library and moves its file', async () => {
    const res = await request(app)
      .delete('/api/campaign/audio')
      .query({ path: 'rain.ogg' })
    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      path: 'rain.ogg',
      movedTo: 'deleted/audio/rain.ogg',
    })
    // The library lists files, so the track is gone only once the file is.
    const list = await request(app).get('/api/campaign/audio')
    expect(list.body.map((track) => track.path)).not.toContain('rain.ogg')
    expect(fs.existsSync(path.join(audio, 'rain.ogg'))).toBe(false)
    expect(
      fs.existsSync(path.join(campaignFolder, 'deleted', 'audio', 'rain.ogg')),
    ).toBe(true)
    // Its entry goes; the other entries and data.json's other lists stay.
    const data = readData()
    expect(data.ambiences).toEqual([])
    expect(data.bgms.map((entry) => entry.label)).toEqual([
      'En Garde or Die',
      'Gone',
    ])
    expect(data.images).toEqual([
      { label: 'Zekie', path: 'portrait-zekie.png' },
    ])
  })

  test('a deleted music track keeps its sub-folder under deleted/audio', async () => {
    const res = await request(app)
      .delete('/api/campaign/audio')
      .query({ path: 'night/boss-dagon.ogg' })
    expect(res.body.movedTo).toBe('deleted/audio/night/boss-dagon.ogg')
    const list = await request(app).get('/api/campaign/audio')
    expect(list.body.map((track) => track.path)).not.toContain(
      'night/boss-dagon.ogg',
    )
  })

  test('a track deleted twice under one name keeps both files', async () => {
    await request(app).delete('/api/campaign/audio').query({ path: 'rain.ogg' })
    fs.writeFileSync(path.join(audio, 'rain.ogg'), 'second')
    const res = await request(app)
      .delete('/api/campaign/audio')
      .query({ path: 'rain.ogg' })
    expect(res.body.movedTo).toBe('deleted/audio/rain-2.ogg')
    const deleted = path.join(campaignFolder, 'deleted', 'audio')
    expect(fs.readdirSync(deleted).sort()).toEqual(['rain-2.ogg', 'rain.ogg'])
  })

  test('deleting a missing track is a 404', async () => {
    const res = await request(app)
      .delete('/api/campaign/audio')
      .query({ path: 'nowhere.ogg' })
    expect(res.status).toBe(404)
  })

  test('a path outside audio/ cannot be deleted', async () => {
    const res = await request(app)
      .delete('/api/campaign/audio')
      .query({ path: '../data.json' })
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(fs.existsSync(dataPath)).toBe(true)
  })

  test('lists audio files with their label, kind and music type', async () => {
    const res = await request(app).get('/api/campaign/audio')
    expect(res.status).toBe(200)
    expect(res.body).toEqual([
      {
        path: 'bgm-engarde-or-die.mp3',
        name: 'bgm-engarde-or-die',
        label: 'En Garde or Die',
        kind: 'music',
        type: '',
        tags: [],
        prompt: '',
      },
      {
        path: 'night/boss-dagon.ogg',
        name: 'boss-dagon',
        label: 'Boss Dagon',
        kind: 'music',
        type: 'boss',
        tags: [],
        prompt: '',
      },
      {
        path: 'rain.ogg',
        name: 'rain',
        label: 'Rain',
        kind: 'ambience',
        type: '',
        tags: [],
        prompt: '',
      },
      {
        path: 'verzog_catacombs-bgm.ogg',
        name: 'verzog_catacombs-bgm',
        label: 'Verzog Catacombs',
        kind: 'music',
        type: '',
        tags: [],
        prompt: '',
      },
    ])
  })

  test('saving details changes only that bgms entry', async () => {
    const res = await request(app)
      .put('/api/campaign/audio/details')
      .query({ path: 'bgm-engarde-or-die.mp3' })
      .send({ label: ' Duel ', type: 'combat', tags: ['Fast', 'fast'] })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({
      label: 'Duel',
      type: 'combat',
      tags: ['fast'],
    })
    const data = readData()
    expect(data.bgms[0]).toEqual({
      label: 'Duel',
      path: 'audio/bgm-engarde-or-die.mp3',
      note: 'kept',
      type: 'combat',
      tags: ['fast'],
    })
    expect(data.bgms[1]).toEqual({ label: 'Gone', path: 'audio/deleted.mp3' })
    expect(data.images).toEqual([
      { label: 'Zekie', path: 'portrait-zekie.png' },
    ])
    expect(data.ambiences).toEqual([{ label: 'Rain', path: 'audio/rain.ogg' }])
  })

  test('saving details keeps the stored prompt', async () => {
    const data = readData()
    data.bgms[0].prompt = 'Fast strings for a duel'
    writeData(data)
    const res = await request(app)
      .put('/api/campaign/audio/details')
      .query({ path: 'bgm-engarde-or-die.mp3' })
      .send({ label: 'En Garde', type: 'combat', tags: [] })
    expect(res.status).toBe(200)
    expect(res.body.prompt).toBe('Fast strings for a duel')
    expect(readData().bgms[0].prompt).toBe('Fast strings for a duel')
  })

  test('saving details of a track with no entry adds one', async () => {
    await request(app)
      .put('/api/campaign/audio/details')
      .query({ path: 'night/boss-dagon.ogg' })
      .send({ tags: ['dagon'] })
      .expect(200)
    expect(readData().bgms[2]).toEqual({
      label: 'Boss Dagon',
      path: 'night/boss-dagon.ogg',
      type: '',
      tags: ['dagon'],
    })
  })

  test('details keep the file’s indentation', async () => {
    writeData(readData(), 4)
    await request(app)
      .put('/api/campaign/audio/details')
      .query({ path: 'rain.ogg' })
      .send({ label: 'Rain' })
      .expect(200)
    expect(fs.readFileSync(dataPath, 'utf8')).toMatch(/^\{\n {4}"id"/)
  })

  test('details are validated and need an existing file', async () => {
    const bad = await request(app)
      .put('/api/campaign/audio/details')
      .query({ path: 'rain.ogg' })
      .send({ type: 'polka' })
    expect(bad.status).toBe(400)
    expect(bad.body.details.length).toBeGreaterThan(0)
    const missing = await request(app)
      .put('/api/campaign/audio/details')
      .query({ path: 'gone.mp3' })
      .send({ label: 'Gone' })
    expect(missing.status).toBe(404)
    const outside = await request(app)
      .put('/api/campaign/audio/details')
      .query({ path: '../data.json' })
      .send({ label: 'x' })
    expect(outside.status).toBe(400)
  })

  test('details are not saved over an unreadable data.json', async () => {
    fs.writeFileSync(dataPath, '{ broken')
    const res = await request(app)
      .put('/api/campaign/audio/details')
      .query({ path: 'rain.ogg' })
      .send({ label: 'Rain' })
    expect(res.status).toBe(500)
    expect(fs.readFileSync(dataPath, 'utf8')).toBe('{ broken')
  })

  test('uploads a track with its details', async () => {
    const res = await request(app)
      .post('/api/campaign/audio')
      .query({ name: 'Market Day.MP3', tags: 'town, busy' })
      .set('Content-Type', 'audio/mpeg')
      .send(Buffer.from('mp3 bytes'))
    expect(res.status).toBe(201)
    expect(res.body).toEqual({
      path: 'market-day.mp3',
      name: 'market-day',
      label: 'Market Day',
      kind: 'music',
      type: 'town',
      tags: ['town', 'busy'],
      prompt: '',
    })
    expect(fs.readFileSync(path.join(audio, 'market-day.mp3'), 'utf8')).toBe(
      'mp3 bytes',
    )
    expect(readData().bgms.at(-1)).toMatchObject({ path: 'market-day.mp3' })
  })

  test('an upload never replaces a file', async () => {
    const res = await request(app)
      .post('/api/campaign/audio')
      .query({ name: 'rain.ogg', label: 'Storm', type: 'tension' })
      .set('Content-Type', 'audio/ogg')
      .send(Buffer.from('new'))
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({
      path: 'rain-2.ogg',
      label: 'Storm',
      type: 'tension',
    })
    expect(fs.readFileSync(path.join(audio, 'rain.ogg'), 'utf8')).toBe('audio')
  })

  test('making a music track a brew moves it to ambiences, and back', async () => {
    const toBrew = await request(app)
      .put('/api/campaign/audio/details')
      .query({ path: 'bgm-engarde-or-die.mp3' })
      .send({ label: 'Duel Wind', tags: ['wind'], kind: 'ambience' })
    expect(toBrew.status).toBe(200)
    expect(toBrew.body).toMatchObject({
      kind: 'ambience',
      label: 'Duel Wind',
      type: '',
      tags: ['wind'],
    })
    let data = readData()
    expect(data.bgms).toEqual([{ label: 'Gone', path: 'audio/deleted.mp3' }])
    expect(data.ambiences).toEqual([
      { label: 'Rain', path: 'audio/rain.ogg' },
      {
        label: 'Duel Wind',
        path: 'audio/bgm-engarde-or-die.mp3',
        note: 'kept',
        tags: ['wind'],
      },
    ])

    const back = await request(app)
      .put('/api/campaign/audio/details')
      .query({ path: 'bgm-engarde-or-die.mp3' })
      .send({ label: 'Duel', type: 'combat', tags: [], kind: 'music' })
    expect(back.body).toMatchObject({ kind: 'music', type: 'combat' })
    data = readData()
    expect(data.ambiences).toEqual([{ label: 'Rain', path: 'audio/rain.ogg' }])
    expect(data.bgms.at(-1)).toEqual({
      label: 'Duel',
      path: 'audio/bgm-engarde-or-die.mp3',
      note: 'kept',
      type: 'combat',
      tags: [],
    })
  })

  test('a brew keeps its kind and tags when its details change', async () => {
    const res = await request(app)
      .put('/api/campaign/audio/details')
      .query({ path: 'rain.ogg' })
      .send({ label: 'Heavy Rain', tags: ['Storm'], type: 'calm' })
    expect(res.body).toMatchObject({
      kind: 'ambience',
      label: 'Heavy Rain',
      type: '',
      tags: ['storm'],
    })
    expect(readData().ambiences).toEqual([
      { label: 'Heavy Rain', path: 'audio/rain.ogg', tags: ['storm'] },
    ])
    const listed = await request(app).get('/api/campaign/audio')
    expect(listed.body.find((t) => t.path === 'rain.ogg').tags).toEqual([
      'storm',
    ])
  })

  test('an upload with kind=ambience is a brew', async () => {
    const res = await request(app)
      .post('/api/campaign/audio')
      .query({ name: 'Campfire.ogg', kind: 'ambience', tags: 'fire' })
      .set('Content-Type', 'audio/ogg')
      .send(Buffer.from('ogg'))
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({
      path: 'campfire.ogg',
      kind: 'ambience',
      label: 'Campfire',
      type: '',
      tags: ['fire'],
    })
    expect(readData().ambiences.at(-1)).toEqual({
      label: 'Campfire',
      path: 'campfire.ogg',
      tags: ['fire'],
    })
    expect(readData().bgms.some((e) => e.path === 'campfire.ogg')).toBe(false)
  })

  test('an unknown kind is refused', async () => {
    const res = await request(app)
      .put('/api/campaign/audio/details')
      .query({ path: 'rain.ogg' })
      .send({ label: 'Rain', kind: 'jingle' })
    expect(res.status).toBe(400)
  })

  test('uploads refuse other files, empty bodies and bad details', async () => {
    const post = (query, body, type = 'audio/mpeg') =>
      request(app)
        .post('/api/campaign/audio')
        .query(query)
        .set('Content-Type', type)
        .send(body)
    expect((await post({ name: 'x.txt' }, Buffer.from('x'))).status).toBe(400)
    expect((await post({ name: 'x.mp3' }, Buffer.alloc(0))).status).toBe(400)
    expect(
      (await post({ name: 'x.mp3', type: 'polka' }, Buffer.from('x'))).status,
    ).toBe(400)
    expect(
      (await post({ name: 'x.mp3' }, 'not audio', 'text/plain')).status,
    ).toBe(400)
    expect(fs.existsSync(path.join(audio, 'x.mp3'))).toBe(false)
  })
})
