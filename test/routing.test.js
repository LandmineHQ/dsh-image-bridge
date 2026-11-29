import test from 'node:test'
import assert from 'node:assert/strict'
import { connectionsFor, routeKey, selectedRoute, visionFor, visionTokenLimit, bridgedModalities, isImagePath } from '../bridge.js'

const route = (provider, model) => ({ provider, model })
const edge = (targetProvider, targetModel, visionProvider, visionModel) => ({
  target: route(targetProvider, targetModel),
  vision: route(visionProvider, visionModel),
})
const config = connections => ({ enabled: true, connections })

test('each vision model uses its own override, then the provider default, then 4096', () => {
  const vision = route('v', 'reader')
  const settings = { visionTokenLimits: [{ vision, maxTokens: 3000 }] }
  assert.equal(visionTokenLimit(settings, vision, 8192), 3000)
  assert.equal(visionTokenLimit({ visionTokenLimits: [] }, vision, 8192), 8192)
  assert.equal(visionTokenLimit({ visionTokenLimits: [] }, vision, undefined), 4096)
  assert.equal(visionTokenLimit({}, route('v', 'other'), 8192), 8192)
  assert.equal(visionTokenLimit({ visionTokenLimits: [{ vision, maxTokens: 0 }] }, vision, 8192), 8192)
})

test('token overrides are keyed by exact provider and model', () => {
  const settings = { visionTokenLimits: [{ vision: route('v1', 'reader'), maxTokens: 2000 }] }
  assert.equal(visionTokenLimit(settings, route('v1', 'reader'), 8192), 2000)
  assert.equal(visionTokenLimit(settings, route('v2', 'reader'), 8192), 8192)
  assert.equal(visionTokenLimit(settings, route('v1', 'other'), 8192), 8192)
})

test('only image-looking paths take the bridge guidance for read_image', () => {
  for (const path of ['a.png', 'A.JPG', 'b.jpeg', 'c.webp', 'd.gif', '/tmp/e.png?v=2']) assert.equal(isImagePath(path), true, path)
  for (const path of ['a.pdf', 'notes.txt', 'image', undefined, 7, 'png']) assert.equal(isImagePath(path), false, String(path))
})

test('a bridged text-only route reports image input for prompt admission only', () => {
  const textOnly = { inputModalities: ['text'] }
  const bridged = bridgedModalities(textOnly, true)
  assert.deepEqual(bridged.inputModalities, ['text', 'image'])
  assert.deepEqual(textOnly.inputModalities, ['text'])
  assert.equal(bridgedModalities(textOnly, false), textOnly)
  const native = { inputModalities: ['text', 'image'] }
  assert.equal(bridgedModalities(native, true), native)
  const unknown = { inputModalities: undefined }
  assert.equal(bridgedModalities(unknown, true), unknown)
  assert.deepEqual(bridgedModalities({ inputModalities: ['image'] }, true).inputModalities, ['image'])
})

test('routes each exact target to its own vision endpoint across providers and models', () => {
  const connections = [
    edge('alpha', 'text-pro', 'vision-a', 'reader'),
    edge('alpha', 'text-fast', 'vision-b', 'reader'),
    edge('other-provider', 'text-pro', 'vision-c', 'reader'),
  ]
  const settings = config(connections)
  assert.deepEqual(visionFor(settings, route('alpha', 'text-pro')), route('vision-a', 'reader'))
  assert.deepEqual(visionFor(settings, route('alpha', 'text-fast')), route('vision-b', 'reader'))
  assert.deepEqual(visionFor(settings, route('other-provider', 'text-pro')), route('vision-c', 'reader'))
  assert.equal(visionFor(settings, route('alpha', 'unknown')), undefined)
  assert.equal(selectedRoute(settings, route('alpha', 'text-fast')), true)
})

test('a missing or null blueprint migrates each legacy target to the shared legacy vision route', () => {
  const legacy = {
    enabled: true,
    targets: [route('p', 'one'), route('q', 'two')],
    vision: route('vision', 'shared'),
  }
  const expected = legacy.targets.map(target => ({ target, vision: legacy.vision }))
  assert.deepEqual(connectionsFor(legacy), expected)
  assert.deepEqual(connectionsFor({ ...legacy, connections: null }), expected)
  assert.deepEqual(visionFor(legacy, route('q', 'two')), legacy.vision)
})

test('an explicit empty connections array disconnects legacy routes and never falls back', () => {
  const legacy = {
    enabled: true,
    connections: [],
    targets: [route('p', 'one')],
    vision: route('vision', 'old'),
  }
  assert.deepEqual(connectionsFor(legacy), [])
  assert.equal(visionFor(legacy, route('p', 'one')), undefined)
  assert.equal(selectedRoute(legacy, route('p', 'one')), false)
})

test('ambiguous duplicate targets are retained for detection and fail closed', () => {
  const duplicate = edge('p', 'same', 'v1', 'reader')
  const settings = config([duplicate, { ...duplicate, vision: route('v2', 'reader') }])
  assert.equal(connectionsFor(settings).length, 2)
  assert.equal(visionFor(settings, route('p', 'same')), undefined)
  assert.equal(selectedRoute(settings, route('p', 'same')), false)
})

test('a route must have one valid connection and the bridge must be enabled', () => {
  const settings = config([
    { target: route('p', 'bad'), vision: { provider: '', model: 'reader' } },
    edge('p', 'ok', 'v', 'reader'),
  ])
  assert.equal(visionFor(settings, route('p', 'bad')), undefined)
  assert.equal(selectedRoute(settings, route('p', 'bad')), false)
  assert.equal(selectedRoute({ ...settings, enabled: false }, route('p', 'ok')), false)
  assert.equal(selectedRoute({ ...settings, enabled: true }, route('p', 'ok')), true)
})

test('the provider is part of target identity and returned vision refs are detached', () => {
  const settings = config([edge('p1', 'text', 'vision', 'reader'), edge('p2', 'text', 'vision', 'reader')])
  assert.notEqual(routeKey(route('p1', 'text')), routeKey(route('p2', 'text')))
  const result = visionFor(settings, route('p1', 'text'))
  result.model = 'mutated'
  assert.equal(visionFor(settings, route('p1', 'text')).model, 'reader')
})
