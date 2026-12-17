import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest'
import express from 'express'
import request from 'supertest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createCampaignService } from '../campaign/service.mjs'
import { createImageLibraryService } from '../images/service.mjs'
import { createSoundLibraryService } from '../sound/service.mjs'
import {
  createAnyTaleClient,
  parseEventStream,
  readProgressFrame,
} from './anytale-client.mjs'
import { createImageGenerationService, nameFromPrompt } from './service.mjs'
import { createImageGenerationRouter } from './router.mjs'
import {
  startAnyTaleMock,
  OGG_BYTES,
  PNG_PIXEL,
} from '../../test/mocks/anytale-mock.mjs'

const PORTRAIT = 'Text to Image (Fantasy Portrait)'

describe('parseEventStream', () => {
  test('splits events, keeps the unfinished rest and skips comments', () => {
    const { events, rest } = parseEventStream(
      ': ping\n\nevent: progress\ndata: {"a":1}\n\nevent: complete\r\ndata: {"b"',
    )
    expect(events).toEqual([{ event: 'progress', data: '{"a":1}' }])
    expect(rest).toBe('event: complete\ndata: {"b"')
  })
})

describe('readProgressFrame', () => {
  const channel = 'progress:task-1'
  const envelope = (event, data, ch = channel) => ({
    event: 'message',
    data: JSON.stringify({ channel: ch, event, data }),
  })

  test("reads AnyTale's channel envelopes", () => {
    expect(
      readProgressFrame(
        envelope('progress', { progress: { percentage: 40 } }),
        channel,
      ),
    ).toEqual({ type: 'progress', message: { progress: { percentage: 40 } } })
    expect(readProgressFrame(envelope('complete', {}), channel).type).toBe(
      'complete',
    )
    expect(readProgressFrame(envelope('error', {}), channel).type).toBe('error')
    expect(readProgressFrame(envelope('cancelled', {}), channel).type).toBe(
      'cancelled',
    )
    expect(
      readProgressFrame(envelope('update', { status: 'completed' }), channel)
        .type,
    ).toBe('complete')
  })

  test('skips other channels and frames that are not JSON', () => {
    expect(
      readProgressFrame(envelope('complete', {}, 'progress:task-2'), channel),
    ).toBeNull()
    expect(readProgressFrame({ event: 'message', data: 'hi' }, channel)).toBe(
      null,
    )
  })

  test('still reads the older per-task stream', () => {
    expect(
      readProgressFrame(
        { event: 'error-event', data: '{"status":"error"}' },
        channel,
      ),
    ).toEqual({ type: 'error', message: { status: 'error' } })
  })
})

describe('nameFromPrompt', () => {
  test('takes the first words', () => {
    expect(nameFromPrompt('A misty tower, on a hill, at dawn with crows')).toBe(
      'A misty tower on a hill',
    )
    expect(nameFromPrompt('  ')).toBe('Generated image')
  })
})

describe('image generation routes', () => {
  let root
  let staging
  let mock
  let campaign
  let images
  let service
  let app

  function makeService(url = mock.url) {
    return createImageGenerationService({
      client: createAnyTaleClient({ url, timeoutMs: 2000 }),
      images,
      sound: createSoundLibraryService({ campaign }),
      stagingDir: staging,
    })
  }

  function makeApp(svc) {
    const a = express()
    a.use(express.json())
    a.use(createImageGenerationRouter({ service: svc }))
    return a
  }

  async function waitFor(check, ms = 3000) {
    const start = Date.now()
    for (;;) {
      const result = check()
      if (result) return result
      if (Date.now() - start > ms) throw new Error('timed out')
      await new Promise((r) => setTimeout(r, 10))
    }
  }

  const job = (id) => service.list().find((j) => j.id === id)

  beforeEach(async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'gen-'))
    staging = path.join(root, 'generated')
    campaign = createCampaignService({
      campaignsRoot: path.join(root, 'campaigns'),
      getCampaignId: () => 'shadow-of-ashes',
    })
    campaign.ensureFolder()
    fs.writeFileSync(
      path.join(campaign.getFolder(), 'data.json'),
      JSON.stringify({ name: 'Shadow of Ashes', cards: [1] }, null, 2) + '\n',
    )
    images = createImageLibraryService({ campaign })
    mock = await startAnyTaleMock()
    service = makeService()
    app = makeApp(service)
  })

  afterEach(async () => {
    service.close()
    await mock.close()
    fs.rmSync(root, { recursive: true, force: true })
  })

  test('lists text-to-image then text-to-music workflows, without the image format input', async () => {
    const res = await request(app).get('/api/image-generation/workflows')
    expect(res.status).toBe(200)
    expect(res.body.map((w) => [w.name, w.media])).toEqual([
      [PORTRAIT, 'image'],
      ['Text to Image (Fantasy Landscape)', 'image'],
      ['Text to Music', 'audio'],
    ])
    expect(res.body[0].orientation).toBe('portrait')
    expect(res.body[0].extraInputs.map((i) => i.id)).toEqual([
      'steps',
      'usePostProcessing',
    ])
  })

  test('reports AnyTale reachable, or not, with its address', async () => {
    const ok = await request(app).get('/api/image-generation/status')
    expect(ok.body).toEqual({ reachable: true, url: mock.url })

    const down = makeService('http://127.0.0.1:9')
    const res = await request(makeApp(down)).get('/api/image-generation/status')
    expect(res.body.reachable).toBe(false)
    expect(res.body.message).toMatch(/not reachable at http:\/\/127\.0\.0\.1:9/)
    const workflows = await request(makeApp(down)).get(
      '/api/image-generation/workflows',
    )
    expect(workflows.status).toBe(503)
  })

  test('runs a generation to a staged result', async () => {
    const res = await request(app)
      .post('/api/image-generation/jobs')
      .send({
        workflow: PORTRAIT,
        prompt: 'A misty tower',
        subtype: 'location',
        inputs: { steps: '12', usePostProcessing: 1 },
        context: { path: 'locations/tower.md' },
      })
    expect(res.status).toBe(201)
    const id = res.body.id
    expect(res.body).toMatchObject({
      status: 'starting',
      name: 'A misty tower',
    })

    const taskId = await mock.waitForTask()
    expect(mock.requests[0].body).toEqual({
      workflow: PORTRAIT,
      prompt: 'A misty tower',
      name: 'A misty tower',
      steps: 12,
      usePostProcessing: true,
      imageFormat: 'png',
    })
    mock.push(taskId, 40, 'Sampling')
    await waitFor(() => job(id)?.progress === 40)
    expect(job(id)).toMatchObject({ status: 'running', step: 'Sampling' })

    mock.finish(taskId)
    await waitFor(() => job(id)?.status === 'done')
    expect(job(id)).toMatchObject({
      progress: 100,
      imageUrl: `/api/image-generation/jobs/${id}/image`,
      caption: { name: 'Misty Tower', description: 'A tower in the mist.' },
    })
    expect(fs.readFileSync(path.join(staging, `${id}.png`))).toEqual(PNG_PIXEL)

    const image = await request(app).get(
      `/api/image-generation/jobs/${id}/image`,
    )
    expect(image.status).toBe(200)
    expect(image.headers['content-type']).toMatch(/image\/png/)
    // Nothing has reached the campaign yet.
    expect(images.list()).toEqual([])
  })

  test('refuses an unknown workflow, an empty prompt and unknown inputs', async () => {
    const post = (body) =>
      request(app).post('/api/image-generation/jobs').send(body)
    expect((await post({ workflow: 'Image Edit', prompt: 'x' })).status).toBe(
      400,
    )
    expect(
      (await post({ workflow: PORTRAIT, prompt: ' ' })).body.error,
    ).toMatch(/Write a prompt/)
    expect(
      (
        await post({
          workflow: PORTRAIT,
          prompt: 'x',
          inputs: { imageFormat: 'exr' },
        })
      ).status,
    ).toBe(400)
    expect(mock.requests).toEqual([])
  })

  test("marks a job failed with AnyTale's error", async () => {
    const { body } = await request(app)
      .post('/api/image-generation/jobs')
      .send({ workflow: PORTRAIT, prompt: 'A tower' })
    mock.fail(await mock.waitForTask())
    await waitFor(() => job(body.id)?.status === 'failed')
    expect(job(body.id).error).toBe('ComfyUI ran out of memory (CUDA)')
  })

  test('marks a job failed while AnyTale is still starting its services', async () => {
    mock.state.servicesReady = false
    const { body } = await request(app)
      .post('/api/image-generation/jobs')
      .send({ workflow: PORTRAIT, prompt: 'A tower' })
    await waitFor(() => job(body.id)?.status === 'failed')
    expect(job(body.id).error).toMatch(/still starting/)
  })

  test('follows the older per-task progress stream too', async () => {
    const legacy = await startAnyTaleMock({ legacy: true })
    const older = makeService(legacy.url)
    try {
      const { id } = await older.start({
        workflow: PORTRAIT,
        prompt: 'A tower',
      })
      const taskId = await legacy.waitForTask()
      legacy.push(taskId, 50, 'Sampling')
      legacy.finish(taskId)
      await waitFor(
        () => older.list().find((j) => j.id === id)?.status === 'done',
      )
    } finally {
      older.close()
      await legacy.close()
    }
  })

  test('marks a job failed when the finished file cannot be fetched', async () => {
    const { body } = await request(app)
      .post('/api/image-generation/jobs')
      .send({ workflow: PORTRAIT, prompt: 'A tower' })
    mock.finish(await mock.waitForTask(), { imageUrl: '/media/missing.png' })
    await waitFor(() => job(body.id)?.status === 'failed')
    expect(job(body.id).error).toMatch(/404/)
  })

  test('cancels a running job in AnyTale', async () => {
    const { body } = await request(app)
      .post('/api/image-generation/jobs')
      .send({ workflow: PORTRAIT, prompt: 'A tower' })
    const taskId = await mock.waitForTask()
    mock.push(taskId, 10, 'Loading')
    await waitFor(
      () => job(body.id)?.status === 'running' && job(body.id).progress === 10,
    )
    const res = await request(app).post(
      `/api/image-generation/jobs/${body.id}/cancel`,
    )
    expect(res.status).toBe(200)
    expect(res.body.status).toBe('cancelled')
    expect(mock.cancels).toEqual([taskId])
    // A second cancel is refused.
    const again = await request(app).post(
      `/api/image-generation/jobs/${body.id}/cancel`,
    )
    expect(again.status).toBe(409)
  })

  async function finishedJob(extra = {}) {
    const { body } = await request(app)
      .post('/api/image-generation/jobs')
      .send({ workflow: PORTRAIT, prompt: 'A misty tower', ...extra })
    mock.finish(await mock.waitForTask())
    await waitFor(() => job(body.id)?.status === 'done')
    return body.id
  }

  test('keeps a result in the image library and clears the staging files', async () => {
    const id = await finishedJob({
      subtype: 'location',
      context: { path: 'a.md' },
    })
    const res = await request(app)
      .post(`/api/image-generation/jobs/${id}/keep`)
      .send({
        label: 'Misty Tower',
        tags: ['Tower', 'mist'],
        subtype: 'location',
      })
    expect(res.status).toBe(201)
    expect(res.body).toEqual({
      image: {
        path: 'misty-tower.png',
        name: 'misty-tower',
        label: 'Misty Tower',
        subtype: 'location',
        tags: ['tower', 'mist'],
        prompt: 'A misty tower',
      },
      context: { path: 'a.md' },
    })
    expect(
      fs.readFileSync(
        path.join(campaign.folderFor('images'), 'misty-tower.png'),
      ),
    ).toEqual(PNG_PIXEL)
    const data = JSON.parse(
      fs.readFileSync(path.join(campaign.getFolder(), 'data.json'), 'utf8'),
    )
    expect(data.cards).toEqual([1])
    expect(data.images).toEqual([
      {
        label: 'Misty Tower',
        path: 'misty-tower.png',
        tags: ['tower', 'mist'],
        subtype: 'location',
        prompt: 'A misty tower',
      },
    ])
    expect(fs.readdirSync(staging)).toEqual([])
    expect(service.list()).toEqual([])

    // A second keep with the same label gets a free name.
    const second = await finishedJob()
    const res2 = await request(app)
      .post(`/api/image-generation/jobs/${second}/keep`)
      .send({ label: 'Misty Tower', tags: [] })
    expect(res2.body.image.path).toBe('misty-tower-2.png')
  })

  test('a music job runs, its track is served, and Keep puts it in audio/ and bgms', async () => {
    const { body } = await request(app)
      .post('/api/image-generation/jobs')
      .send({
        workflow: 'Text to Music',
        prompt: 'A tense duel',
        subtype: 'combat',
      })
    expect(body.media).toBe('audio')
    mock.finish(await mock.waitForTask(), {
      imageUrl: undefined,
      audioUrl: '/media/duel.ogg',
      name: 'Tense Duel',
    })
    await waitFor(() => job(body.id)?.status === 'done')
    expect(job(body.id).audioUrl).toBe(
      `/api/image-generation/jobs/${body.id}/audio`,
    )
    expect(job(body.id).imageUrl).toBeUndefined()
    const audio = await request(app)
      .get(`/api/image-generation/jobs/${body.id}/audio`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => cb(null, Buffer.concat(chunks)))
      })
    expect(audio.status).toBe(200)
    expect(audio.body).toEqual(OGG_BYTES)
    expect(
      (await request(app).get(`/api/image-generation/jobs/${body.id}/image`))
        .status,
    ).toBe(404)

    const kept = await request(app)
      .post(`/api/image-generation/jobs/${body.id}/keep`)
      .send({ label: 'Tense Duel', type: 'combat', tags: ['Duel'] })
    expect(kept.status).toBe(201)
    expect(kept.body.track).toEqual({
      path: 'tense-duel.ogg',
      name: 'tense-duel',
      label: 'Tense Duel',
      kind: 'music',
      type: 'combat',
      tags: ['duel'],
      prompt: 'A tense duel',
    })
    expect(
      fs.readFileSync(path.join(campaign.folderFor('audio'), 'tense-duel.ogg')),
    ).toEqual(OGG_BYTES)
    const data = JSON.parse(
      fs.readFileSync(path.join(campaign.getFolder(), 'data.json'), 'utf8'),
    )
    expect(data.bgms).toEqual([
      {
        label: 'Tense Duel',
        path: 'tense-duel.ogg',
        type: 'combat',
        tags: ['duel'],
        prompt: 'A tense duel',
      },
    ])
    expect(data.images).toBeUndefined()
    expect(fs.readdirSync(staging)).toEqual([])
  })

  test('a brew job keeps its sound as a brew in ambiences', async () => {
    const { body } = await request(app)
      .post('/api/image-generation/jobs')
      .send({
        workflow: 'Text to Music',
        prompt: 'Rain on a roof',
        subtype: 'brew',
      })
    expect(body.subtype).toBe('brew')
    mock.finish(await mock.waitForTask(), {
      audioUrl: '/media/rain.ogg',
      name: 'Rain on a Roof',
    })
    await waitFor(() => job(body.id)?.status === 'done')
    const kept = await request(app)
      .post(`/api/image-generation/jobs/${body.id}/keep`)
      .send({ label: 'Roof Rain', tags: ['rain'] })
    expect(kept.status).toBe(201)
    expect(kept.body.track).toMatchObject({
      path: 'roof-rain.ogg',
      kind: 'ambience',
      type: '',
      tags: ['rain'],
    })
    const data = JSON.parse(
      fs.readFileSync(path.join(campaign.getFolder(), 'data.json'), 'utf8'),
    )
    expect(data.ambiences).toEqual([
      {
        label: 'Roof Rain',
        path: 'roof-rain.ogg',
        tags: ['rain'],
        prompt: 'Rain on a roof',
      },
    ])
    expect(data.bgms).toBeUndefined()
  })

  test('music needs a music type and a music workflow', async () => {
    const noType = await request(app)
      .post('/api/image-generation/jobs')
      .send({ workflow: 'Text to Music', prompt: 'A duel', subtype: 'map' })
    expect(noType.status).toBe(400)
    const imageForMusic = await request(app)
      .post('/api/image-generation/jobs')
      .send({ workflow: PORTRAIT, prompt: 'A duel', subtype: 'combat' })
    expect(imageForMusic.status).toBe(400)
    expect(mock.requests).toEqual([])
  })

  test('a music job refuses bad track details and keeps the result', async () => {
    const { body } = await request(app)
      .post('/api/image-generation/jobs')
      .send({ workflow: 'Text to Music', prompt: 'Calm', subtype: 'calm' })
    mock.finish(await mock.waitForTask(), { audioUrl: '/media/calm.ogg' })
    await waitFor(() => job(body.id)?.status === 'done')
    const res = await request(app)
      .post(`/api/image-generation/jobs/${body.id}/keep`)
      .send({ label: 'Calm', type: 'polka', tags: [] })
    expect(res.status).toBe(400)
    expect(job(body.id).status).toBe('done')
  })

  test('refuses bad details and keeps the result', async () => {
    const id = await finishedJob()
    const res = await request(app)
      .post(`/api/image-generation/jobs/${id}/keep`)
      .send({ label: 'Tower', subtype: 'spaceship', tags: [] })
    expect(res.status).toBe(400)
    expect(job(id).status).toBe('done')
  })

  test('discards a result', async () => {
    const id = await finishedJob()
    const res = await request(app).delete(`/api/image-generation/jobs/${id}`)
    expect(res.status).toBe(204)
    expect(fs.readdirSync(staging)).toEqual([])
    expect(
      (await request(app).delete(`/api/image-generation/jobs/${id}`)).status,
    ).toBe(404)
  })

  test('brings staged results back after a restart', async () => {
    const id = await finishedJob()
    service.close()
    const restarted = makeService()
    expect(restarted.list().map((j) => [j.id, j.status])).toEqual([
      [id, 'done'],
    ])
    const res = await request(makeApp(restarted)).get(
      `/api/image-generation/jobs/${id}/image`,
    )
    expect(res.status).toBe(200)
  })

  test('streams the job list on connect and after changes', async () => {
    const seen = []
    const stop = service.subscribe((jobs) =>
      seen.push(jobs.map((j) => j.status)),
    )
    await request(app)
      .post('/api/image-generation/jobs')
      .send({ workflow: PORTRAIT, prompt: 'A tower' })
    await waitFor(() => seen.some((s) => s[0] === 'running'))
    stop()
    expect(seen[0]).toEqual(['starting'])
  })
})
