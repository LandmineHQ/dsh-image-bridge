import test from 'node:test'
import assert from 'node:assert/strict'
import { abortable, askImage, bridgeStep, HANDLE_SOURCE } from '../bridge.js'

const ref = { attachmentId: 'fixture-boundary', mediaType: 'image/png', bytes: 8, width: 1, height: 1 }
const config = { enabled: true, connections: [{ target: { provider: 'main', model: 'a' }, vision: { provider: 'vision', model: 'reader' } }], vision: { provider: 'vision', model: 'reader' }, maxTokens: 4096, timeoutMs: 1000 }
const payload = (messages = []) => ({ agent: { session: { deriveMessages: () => messages } }, modelSelection: { provider: 'main', model: 'a' }, signal: new AbortController().signal })

// A rejected cleanup after cancellation must not escape into the host process.
test('already-cancelled waits still consume a dependency rejection', async () => {
  const controller = new AbortController()
  controller.abort(new Error('cancelled before wait'))
  const dependency = Promise.reject(new Error('late provider rejection'))
  await assert.rejects(async () => await abortable(dependency, controller.signal), /cancelled before wait/)
  await new Promise(resolve => setImmediate(resolve))
})

test('abortable removes its abort listener on cancellation even if a dependency never settles', async () => {
  const controller = new AbortController()
  let listeners = 0
  const add = controller.signal.addEventListener.bind(controller.signal)
  const remove = controller.signal.removeEventListener.bind(controller.signal)
  controller.signal.addEventListener = (...args) => { listeners++; return add(...args) }
  controller.signal.removeEventListener = (...args) => { listeners--; return remove(...args) }
  const operation = abortable(new Promise(() => {}), controller.signal)
  controller.abort(new Error('cancel wait'))
  await assert.rejects(operation, /cancel wait/)
  assert.equal(listeners, 0)
})

test('cancelled vision cleanup rejection never becomes an unhandled process error', async () => {
  const controller = new AbortController()
  const pending = Promise.withResolvers()
  let entered
  const started = new Promise(resolve => { entered = resolve })
  const llm = { resolveModelInfo: async () => ({ inputModalities: ['text', 'image'] }), prepareCall: async settings => ({ config: settings, inputModalities: ['text', 'image'], stream: () => ({
    [Symbol.asyncIterator]() { return this },
    next() { entered(); return pending.promise },
    async return() { throw new Error('provider cleanup failed') },
  }) }) }
  const operation = askImage(llm, ref, config, { question: 'Read it', signal: controller.signal })
  try {
    await started
    controller.abort(new Error('cancel active vision'))
    await assert.rejects(operation, /cancel active vision/)
    await new Promise(resolve => setImmediate(resolve))
  } finally { pending.resolve({ done: true }) }
})

test('overlong visible answers are rejected rather than cached or accepted', async () => {
  const llm = { resolveModelInfo: async () => ({ inputModalities: ['text', 'image'] }), prepareCall: async settings => ({ config: settings, inputModalities: ['text', 'image'], stream: async function* () {
    yield { type: 'text-delta', index: 0, text: 'x'.repeat(65537) }
    yield { type: 'finish', reason: { kind: 'stop' } }
  } }) }
  await assert.rejects(askImage(llm, ref, config, { question: 'Read it' }), /exceeded the output limit/)
})

test('model switch from unmapped to mapped announces existing image without sending it', async () => {
  const message = { role: 'user', source: { kind: 'user' }, content: [{ type: 'image', attachment: ref }] }
  let requests = 0
  const llm = { resolveModelInfo: async () => ({ inputModalities: ['text'] }), prepareCall() { requests++; throw new Error('unexpected vision call') } }
  const decision = { kind: 'enter', messages: [] }
  const prior = { ...payload([message]), modelSelection: { provider: 'main', model: 'unmapped' } }
  assert.equal(await bridgeStep(llm, config, prior, async () => decision, input => ({ ...input, role: 'user' }), () => undefined), decision)
  const mapped = await bridgeStep(llm, config, payload([message]), async () => decision, input => ({ ...input, role: 'user' }), () => undefined)
  assert.equal(mapped.messages[0].source.kind, HANDLE_SOURCE)
  assert.match(mapped.messages[0].content[0].text, /attachment:fixture-boundary/)
  assert.equal(requests, 0)
})

test('offloaded images retain session ownership without being retranscribed automatically', async () => {
  const history = [{ role: 'user', content: [{ type: 'image', attachment: ref, offloaded: true }] }]
  const llm = { resolveModelInfo: async () => ({ inputModalities: ['text'] }) }
  const result = await bridgeStep(llm, config, payload(history), async () => ({ kind: 'enter', messages: [] }), input => input, () => undefined)
  assert.equal(result.messages[0].source.files[0].attachmentId, ref.attachmentId)
})
