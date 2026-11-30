import test from 'node:test'
import assert from 'node:assert/strict'
import { bridgeStep, modelCatalog, askImage, imageAttachments, imageAddress, HANDLE_SOURCE, inspectionContent, supportsImages, isTextOnly } from '../bridge.js'

const image = (id = 'fixture-image') => ({ attachmentId: id, mediaType: 'image/png', bytes: 42, width: 80, height: 60, name: 'fixture.png' })
const block = id => ({ type: 'image', attachment: image(id) })
const user = (content, source = { kind: 'user' }) => ({ id: 'fixture-user', role: 'user', content, source })
const config = () => ({ enabled: true, connections: [{ target: { provider: 'mixed', model: 'text' }, vision: { provider: 'mixed', model: 'vision' } }], vision: { provider: 'mixed', model: 'vision' }, maxTokens: 4096, timeoutMs: 1000 })
const payload = (history = [], model = 'text') => ({
  agent: { id: 'fixture-session', session: { deriveMessages: () => history } },
  modelSelection: { provider: 'mixed', model }, signal: new AbortController().signal,
})
const identify = input => ({ ...input, role: 'user', id: 'fixture-handle' })
const accessOf = ref => ({ readonlyPath: `/attachments/${ref.attachmentId}.png` })
const ask = (llm, question = 'What does the label say?', options = {}) => askImage(llm, image(), config(), { question, sessionId: 'fixture-session', ...options })
function fakeLlm(chunks = [{ type: 'text-delta', index: 0, text: 'Visible text: HELLO 42' }, { type: 'finish', reason: { kind: 'stop' } }]) {
  return {
    requests: [], prepares: 0,
    async resolveModelInfo(_provider, model) {
      return model === 'vision' ? { inputModalities: ['text', 'image'], defaultMaxTokens: 8192 } : { inputModalities: ['text'] }
    },
    async prepareCall(settings) {
      this.prepares++
      const owner = this
      return { config: settings, inputModalities: ['text', 'image'], stream(request) {
        owner.requests.push(request)
        return (async function* () { yield* chunks })()
      } }
    },
  }
}
function freeze(value) {
  if (value && typeof value === 'object') { Object.freeze(value); Object.values(value).forEach(freeze) }
  return value
}

test('catalog excludes image-capable and unknown targets, preserving text routes in a mixed provider', async () => {
  const llm = {
    listProviders: () => [{ id: 'mixed', name: 'Mixed' }, { id: 'offline', name: 'Offline' }],
    async listModels(provider) {
      if (provider === 'offline') throw new Error('offline')
      return [
        { id: 'text', name: 'Text', inputModalities: ['text'] },
        { id: 'vision', name: 'Vision', inputModalities: ['text', 'image'] },
        { id: 'resolve', name: 'Resolved' }, { id: 'unknown', name: 'Unknown' },
      ]
    },
    async resolveModelInfo(_provider, model) {
      return { inputModalities: model === 'resolve' ? ['text'] : undefined, ...model === 'vision' ? { defaultMaxTokens: 8192 } : {} }
    },
  }
  const result = await modelCatalog(llm)
  assert.deepEqual(result.targets.map(model => model.model), ['text', 'resolve'])
  assert.deepEqual(result.vision.map(model => model.model), ['vision'])
  assert.equal(result.failures[0].provider, 'offline')
  assert.equal(result.vision.find(model => model.model === 'vision').defaultMaxTokens, 8192)
  assert.equal(supportsImages({ inputModalities: ['image'] }), true)
  assert.equal(isTextOnly({}), false)
})

test('catalog keeps a listed modality when exact metadata omits it and reports unknown limits', async () => {
  const llm = {
    listProviders: () => [{ id: 'p', name: 'P' }],
    async listModels() { return [{ id: 'vision', name: 'Vision', inputModalities: ['text', 'image'] }, { id: 'reader', name: 'Reader', inputModalities: ['text', 'image'] }] },
    async resolveModelInfo(_provider, model) {
      if (model === 'reader') throw new Error('metadata unavailable')
      return { inputModalities: undefined }
    },
  }
  const result = await modelCatalog(llm)
  assert.deepEqual(result.vision.map(model => model.model), ['vision', 'reader'])
  const reader = result.vision.find(model => model.model === 'reader')
  assert.equal(reader.defaultMaxTokensKnown, false)
  assert.equal(reader.defaultMaxTokens, undefined)
  assert.equal(result.failures.some(failure => /output limit/.test(failure.message)), true)
})

test('unselected routes, disabled plugin and rejected steps pass through unchanged', async () => {
  const llm = fakeLlm(), decision = { kind: 'enter', messages: [user([block()])], startsRequestSeries: true }
  assert.equal(await bridgeStep(llm, config(), payload([], 'other'), async () => decision, identify, accessOf), decision)
  assert.equal(await bridgeStep(llm, { ...config(), enabled: false }, payload(), async () => decision, identify, accessOf), decision)
  const reject = { kind: 'reject' }
  assert.equal(await bridgeStep(llm, config(), payload(), async () => reject, identify, accessOf), reject)
  assert.equal(llm.prepares, 0)
})

test('an unmapped text target does not prepare a vision request', async () => {
  const llm = fakeLlm()
  const decision = { kind: 'enter', messages: [user([block()])] }
  const settings = { ...config(), connections: [config().connections[0]] }
  assert.equal(await bridgeStep(llm, settings, payload([], 'unmapped'), async () => decision, identify, accessOf), decision)
  assert.equal(llm.prepares, 0)
  assert.equal(llm.requests.length, 0)
})

test('native image capability gained after configuration bypasses the bridge', async () => {
  const llm = fakeLlm()
  llm.resolveModelInfo = async () => ({ inputModalities: ['text', 'image'] })
  const decision = { kind: 'enter', messages: [user([block()])] }
  assert.equal(await bridgeStep(llm, config(), payload(), async () => decision, identify, accessOf), decision)
  assert.equal(llm.prepares, 0)
})

test('upload admission exposes the path and tool hint without preparing or calling vision', async () => {
  const llm = fakeLlm()
  const original = freeze(user([{ type: 'text', text: 'Check this chart' }, block()]))
  const decision = freeze({ kind: 'enter', messages: [original], startsRequestSeries: true })
  const result = await bridgeStep(llm, config(), payload(), async () => decision, identify, accessOf)
  assert.equal(result.messages[0], original)
  assert.equal(result.startsRequestSeries, true)
  assert.equal(result.messages[1].source.kind, HANDLE_SOURCE)
  assert.match(result.messages[1].content[0].text, /\/attachments\/fixture-image.png/)
  assert.match(result.messages[1].content[0].text, /inspect_image/)
  assert.match(result.messages[1].content[0].text, /have not been inspected/)
  assert.doesNotMatch(result.messages[1].content[0].text, /HELLO 42/)
  assert.equal(llm.prepares, 0)
  assert.equal(llm.requests.length, 0)
})

test('restored and pending path notices prevent repeated notices without caching answers', async () => {
  const llm = fakeLlm()
  const history = [{ role: 'tool', id: 'fixture-tool', source: { kind: 'tool', callId: 'fixture-call' }, content: [block()] }]
  const first = await bridgeStep(llm, config(), payload(history), async () => ({ kind: 'enter', messages: [] }), identify, accessOf)
  const restored = JSON.parse(JSON.stringify([...history, ...first.messages]))
  const next = { kind: 'enter', messages: [] }
  assert.equal(await bridgeStep(llm, config(), payload(restored), async () => next, identify, accessOf), next)
  const pending = { kind: 'enter', messages: [user([block()]), ...first.messages] }
  assert.equal(await bridgeStep(llm, config(), payload(), async () => pending, identify, accessOf), pending)
  assert.equal(llm.requests.length, 0)
  await ask(llm, 'What is the title?')
  await ask(llm, 'What are the axis labels?')
  assert.equal(llm.requests.length, 2)
  const textOf = request => request.messages[0].content.find(part => part.type === 'text').text
  assert.match(textOf(llm.requests[0]), /What is the title\?/)
  assert.match(textOf(llm.requests[1]), /What are the axis labels\?/)
})

test('path notices use the blueprint connection and offer attachment addresses if unmapped', async () => {
  const llm = fakeLlm()
  const decision = { kind: 'enter', messages: [user([block()])] }
  const result = await bridgeStep(llm, { ...config(), vision: null }, payload(), async () => decision, identify, () => undefined)
  assert.match(result.messages[1].content[0].text, /attachment:fixture-image/)
  assert.equal(llm.prepares, 0)
  assert.equal(imageAddress(image(), () => undefined), 'attachment:fixture-image')
  assert.equal(imageAttachments([{ content: [{ ...block(), offloaded: true }] }]).length, 1)
})

test('switching execution worlds announces the new path without a vision request', async () => {
  const llm = fakeLlm()
  const original = user([block()])
  const first = await bridgeStep(llm, config(), payload(), async () => ({ kind: 'enter', messages: [original] }), identify, accessOf)
  const second = await bridgeStep(llm, config(), payload(first.messages), async () => ({ kind: 'enter', messages: [] }), identify, () => ({ readonlyPath: '/new-world/image.png' }))
  assert.match(second.messages[0].content[0].text, /new-world/)
  assert.equal(llm.prepares, 0)
})

test('explicit consultation carries only the selected image and concrete question', async () => {
  const llm = fakeLlm()
  const result = await ask(llm, 'Read the red error message only.')
  assert.equal(result.answer, 'Visible text: HELLO 42')
  assert.equal(result.source, undefined)
  assert.equal(result.request.attachments[0].attachmentId, image().attachmentId)
  assert.equal(llm.requests.length, 1)
  const request = llm.requests[0]
  assert.equal(request.messages.length, 1)
  assert.deepEqual(request.messages[0].content[0], block())
  assert.match(request.messages[0].content.find(part => part.type === 'text').text, /Read the red error message only\./)
  assert.equal(request.tools, undefined)
  assert.equal(request.sessionId, 'fixture-session')
  assert.equal(request.maxTokens, 8192)
  assert.match(inspectionContent({ ...result, paths: ['/fixture.png'] })[0].text, /HELLO 42/)
})

test('several images share one vision request and one prompt', async () => {
  const llm = fakeLlm()
  const result = await askImage(llm, [image('fixture-a'), image('fixture-b')], config(), { question: 'Compare both labels.', sessionId: 'fixture-session' })
  assert.equal(llm.requests.length, 1)
  const content = llm.requests[0].messages[0].content
  assert.deepEqual(content.filter(part => part.type === 'image').map(part => part.attachment.attachmentId), ['fixture-a', 'fixture-b'])
  const text = content.find(part => part.type === 'text').text
  assert.match(text, /Image 1: 80x60 pixels/)
  assert.match(text, /Image 2: 80x60 pixels/)
  assert.match(text, /Compare both labels\./)
  assert.equal(result.request.attachments.length, 2)
  assert.match(inspectionContent({ ...result, paths: ['/a.png', '/b.png'] })[0].text, /Files \(2\)/)
})

test('one consultation refuses more images than the documented cap', async () => {
  const llm = fakeLlm()
  const many = Array.from({ length: 9 }, (_unused, index) => image(`fixture-cap-${index}`))
  await assert.rejects(
    () => askImage(llm, many, config(), { question: 'Too many images.', sessionId: 'fixture-session' }),
    /at most 8 images/,
  )
  assert.equal(llm.requests.length, 0)
  assert.equal(llm.prepares, 0)
})

test('a vision model token override replaces its provider default for that model only', async () => {
  const llm = fakeLlm()
  const overridden = await askImage(llm, image(), { ...config(), visionTokenLimits: [{ vision: { provider: 'mixed', model: 'vision' }, maxTokens: 1234 }] }, { question: 'Read it', sessionId: 'fixture-session' })
  assert.equal(overridden.answer, 'Visible text: HELLO 42')
  assert.equal(llm.requests[0].maxTokens, 1234)
  llm.requests.length = 0
  await askImage(llm, image(), { ...config(), visionTokenLimits: [{ vision: { provider: 'other', model: 'vision' }, maxTokens: 1234 }] }, { question: 'Read it', sessionId: 'fixture-session' })
  assert.equal(llm.requests[0].maxTokens, 8192)
})

test('a vision model without a provider default falls back to 4096 tokens', async () => {
  const llm = fakeLlm()
  llm.resolveModelInfo = async () => ({ inputModalities: ['text', 'image'] })
  await ask(llm, 'Read it')
  assert.equal(llm.requests[0].maxTokens, 4096)
})

test('only visible answer text is collected and final blocks do not duplicate deltas', async () => {
  const llm = fakeLlm([
    { type: 'reasoning-delta', index: 0, text: 'private reasoning' },
    { type: 'text-delta', index: 1, text: 'an' },
    { type: 'text-delta', index: 1, text: 'swer' },
    { type: 'block-end', index: 1, block: { type: 'text', text: 'answer' } },
    { type: 'usage', usage: { inputTokens: 10, outputTokens: 3 } },
    { type: 'finish', reason: { kind: 'stop' } },
  ])
  const result = await ask(llm)
  assert.equal(result.answer, 'answer')
  assert.equal(result.usage.outputTokens, 3)
})

for (const [name, chunks, pattern] of [
  ['provider failure', [{ type: 'finish', reason: { kind: 'error', failure: { code: 'AUTH', message: 'secret should not leak' } } }], /AUTH/],
  ['provider cancellation', [{ type: 'finish', reason: { kind: 'aborted', failure: { code: 'ABORTED' } } }], /ABORTED/],
  ['truncation', [{ type: 'text-delta', index: 0, text: 'partial' }, { type: 'finish', reason: { kind: 'max-tokens' } }], /max-tokens/],
  ['empty response', [{ type: 'finish', reason: { kind: 'stop' } }], /no visible text/],
  ['missing finish', [{ type: 'text-delta', index: 0, text: 'partial' }], /MISSING_FINISH/],
]) test(`${name} is never accepted as a vision answer`, async () => {
  await assert.rejects(ask(fakeLlm(chunks)), pattern)
})

test('invalid questions, missing vision and text-only helpers fail before dispatch', async () => {
  const llm = fakeLlm()
  await assert.rejects(ask(llm, '   '), /non-empty/)
  await assert.rejects(ask(llm, 'x'.repeat(16001)), /too long/)
  await assert.rejects(askImage(llm, image(), { ...config(), vision: null }, { question: 'Read it' }), /select a vision model/)
  llm.prepareCall = async () => ({ config: {}, inputModalities: ['text'], stream() { throw new Error('should not dispatch') } })
  await assert.rejects(ask(llm), /no longer accepts images/)
  assert.equal(llm.requests.length, 0)
})

test('cancellation escapes an unresponsive vision stream without returning a successful answer', async () => {
  const controller = new AbortController()
  const llm = fakeLlm()
  llm.prepareCall = async settings => ({ config: settings, inputModalities: ['text', 'image'], stream: () => ({
    [Symbol.asyncIterator]() { return this }, next: () => new Promise(() => {}), return: async () => ({ done: true }),
  }) })
  const operation = ask(llm, 'Read it', { signal: controller.signal })
  setImmediate(() => controller.abort(new Error('fixture cancelled')))
  await assert.rejects(operation, /fixture cancelled/)
})
