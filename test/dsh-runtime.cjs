/** Run with DSH_NODE_EXECUTABLE (ELECTRON_RUN_AS_NODE=1 for Desktop). */
const { registerHooks } = require('node:module')
const { pathToFileURL } = require('node:url')
const path = require('node:path')
const assert = require('node:assert/strict')
if (!process.env.DSH_INSTALL_DIR) throw new Error('Run from a DSH session with DSH_INSTALL_DIR set.')
const anchor = pathToFileURL(path.join(process.env.DSH_INSTALL_DIR, 'package.json')).href
registerHooks({ resolve(specifier, context, next) {
  try { return next(specifier, context) } catch (error) {
    if (!specifier.startsWith('@deepseek-ai/')) throw error
    return next(specifier, { ...context, parentURL: anchor })
  }
} })
;(async () => {
  const root = path.resolve(__dirname, '..')
  const plugin = await import(pathToFileURL(path.join(root, 'index.js')).href)
  const core = await import(pathToFileURL(path.join(root, 'bridge.js')).href)
  const { Session } = await import('@deepseek-ai/dsh-session')
  const { createUserMessage, createAssistantMessage, createToolResultMessage, LlmRuntime, LlmAdapter } = await import('@deepseek-ai/dsh-llm')
  const { Context } = await import('@deepseek-ai/cordis')
  const { ToolsService } = await import('@deepseek-ai/dsh-tools')
  const { ToolExecutionPipeline } = await import('@deepseek-ai/dsh-tools/pipeline')
  const fsTools = await import('@deepseek-ai/dsh-tool-fs')
  const values = { connections: [
    { target: { provider: 'fixture', model: 'text' }, vision: { provider: 'fixture', model: 'vision' } },
    { target: { provider: 'fixture', model: 'text2' }, vision: { provider: 'fixture', model: 'vision2' } },
    { target: { provider: 'alternate', model: 'text' }, vision: { provider: 'alternate', model: 'vision' } },
  ], visionTokenLimits: [{ vision: { provider: 'fixture', model: 'vision2' }, maxTokens: 2048 }] }
  const defaults = plugin.readConfig(plugin.Config({}))
  assert.deepEqual(defaults, { enabled: true, connections: [], visionTokenLimits: [], timeoutMs: 120000 })
  assert.throws(() => plugin.Config({ connections: [{ target: { provider: 'fixture', model: 'text' } }] }))
  assert.throws(() => plugin.Config({ connections: [{ target: { provider: 'fixture', model: 'text' }, vision: { provider: '', model: 'vision' } }] }))
  assert.throws(() => plugin.Config({ connections: [{ target: { provider: 'fixture', model: 'text' }, vision: { provider: 'fixture' } }] }))
  assert.throws(() => plugin.Config({ connections: [null] }))
  assert.throws(() => plugin.Config({ connections: [{ target: null, vision: { provider: 'fixture', model: 'vision' } }] }))
  assert.throws(() => plugin.Config({ connections: [{ target: { provider: 'fixture', model: 'text' }, vision: null }] }))
  const legacyConfig = plugin.readConfig(plugin.Config({ targets: [{ provider: 'fixture', model: 'text' }, { provider: 'fixture', model: 'text2' }], vision: { provider: 'fixture', model: 'vision' } }))
  assert.deepEqual(legacyConfig.connections, [
    { target: { provider: 'fixture', model: 'text' }, vision: { provider: 'fixture', model: 'vision' } },
    { target: { provider: 'fixture', model: 'text2' }, vision: { provider: 'fixture', model: 'vision' } },
  ])
  assert.equal(Object.hasOwn(legacyConfig, 'targets'), false)
  assert.equal(Object.hasOwn(legacyConfig, 'vision'), false)
  assert.deepEqual(plugin.readConfig(plugin.Config({ connections: [], targets: [{ provider: 'fixture', model: 'text' }], vision: { provider: 'fixture', model: 'vision' } })).connections, [])
  assert.throws(() => plugin.Config({ maxTokens: 12.5 }))
  assert.throws(() => plugin.Config({ visionTokenLimits: [{ vision: { provider: 'fixture', model: 'vision' }, maxTokens: 0 }] }))
  const migratedTokens = plugin.readConfig(plugin.Config({
    targets: [{ provider: 'fixture', model: 'text' }], vision: { provider: 'fixture', model: 'vision' }, maxTokens: 8192,
  }))
  assert.deepEqual(migratedTokens.visionTokenLimits, [{ vision: { provider: 'fixture', model: 'vision' }, maxTokens: 8192 }])
  assert.deepEqual(plugin.readConfig(plugin.Config({
    targets: [{ provider: 'fixture', model: 'text' }], vision: { provider: 'fixture', model: 'vision' }, maxTokens: 4096,
  })).visionTokenLimits, [])
  assert.deepEqual(plugin.readConfig(plugin.Config({
    connections: [], visionTokenLimits: [
      { vision: { provider: 'fixture', model: 'vision' }, maxTokens: 3000 },
      { vision: { provider: 'fixture', model: 'vision' }, maxTokens: 7000 },
    ],
  })).visionTokenLimits, [{ vision: { provider: 'fixture', model: 'vision' }, maxTokens: 7000 }])

  const ctx = new Context()
  const storedConfig = { targets: [{ provider: 'legacy', model: 'text' }], vision: { provider: 'legacy', model: 'vision' }, connections: null }
  const settingsStore = { revision: 0, lastOps: [] }
  ctx.provide('settings', {
    describe: () => [{ ns: 'image-bridge', revision: settingsStore.revision }],
    mutate: async (_namespace, ops, expectedRevision) => {
      if (expectedRevision !== settingsStore.revision) throw Object.assign(new Error('settings revision conflict'), { code: 'SETTINGS_CONFLICT' })
      settingsStore.lastOps = ops
      for (const op of ops) if (op.op === 'set' && op.path.length === 1) storedConfig[op.path[0]] = op.value
      settingsStore.revision++
    },
  })
  const calls = { reads: 0, storedReads: 0, saves: 0, observed: 0 }
  const requests = []
  const fixturePath = path.resolve('fixture', 'local.png')
  const storedPath = path.resolve('fixture-attachments', 'uploaded.png')
  const attachment = { attachmentId: 'sha256:' + 'a'.repeat(64), mediaType: 'image/png', bytes: 8, width: 80, height: 60, name: 'uploaded.png' }
  const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
  const selection = { provider: 'fixture', model: 'text' }
  const question = 'What exact error text is visible?'
  const mainCall = { type: 'tool-call', id: 'fixture-main-inspect', name: 'inspect_image', arguments: JSON.stringify({ file_path: storedPath, question }) }
  const countVision = model => requests.filter(request => String(request.model).startsWith('vision') && (!model || request.model === model)).length
  class FixtureAdapter extends LlmAdapter {
    async resolveModel(provider, model) {
      return {
        provider, id: model, name: model,
        inputModalities: ['text', 'text2', 'other'].includes(model) ? ['text'] : ['text', 'image'],
        ...model === 'vision' ? { defaultMaxTokens: 8192 } : {},
      }
    }
    async *stream(options) {
      requests.push(options)
      if (options.model === 'vision' || options.model === 'vision2') {
        yield { type: 'text-delta', index: 0, text: options.model === 'vision2' ? 'SECOND ROUTE: labels are BLUE 99.' : 'The visible error text is HELLO 42.' }
        yield { type: 'finish', reason: { kind: 'stop' } }
      } else if (!options.messages.some(message => message.role === 'tool')) {
        yield { type: 'block-start', index: 0, blockType: 'tool-call' }
        yield { type: 'tool-call-delta', index: 0, id: mainCall.id, name: mainCall.name, argumentsDelta: mainCall.arguments }
        yield { type: 'block-end', index: 0, block: mainCall }
        yield { type: 'finish', reason: { kind: 'tool-calls' } }
      } else {
        yield { type: 'text-delta', index: 0, text: 'The inspection tool reports HELLO 42.' }
        yield { type: 'finish', reason: { kind: 'stop' } }
      }
    }
  }
  ctx.provide('systemPrompt', { tools: () => () => {} })
  ctx.provide('fs', {
    resolve: async input => ({ targetKey: 'fixture-target', displayPath: input }),
    stat: async () => ({ type: 'file', size: 8, version: 'fixture-version' }),
    readBytes: async () => { calls.reads++; return png },
    processPath: () => fixturePath,
    processPathFromHostPath: hostPath => hostPath,
  })
  ctx.provide('attachments', {
    imageLimits: { maxImageBytes: 1000, maxMessageImageBytes: 1000, mediaTypes: ['image/png'] },
    imageHostPath: () => storedPath,
    saveImage: async () => { calls.saves++; return attachment },
    readImage: async (ref, signal) => { signal.throwIfAborted(); calls.storedReads++; assert.equal(ref.attachmentId, attachment.attachmentId); return { ref, data: png } },
  })
  ctx.provide('workingDirectory', { ensure: async () => path.dirname(fixturePath) })
  await ctx.plugin(LlmRuntime)
  ctx.llm.registerAdapter(['fixture', 'alternate'], new FixtureAdapter())
  ctx.llm.listProviders = () => [{ id: 'fixture', name: 'Fixture' }, { id: 'alternate', name: 'Alternate' }]
  ctx.llm.listModels = async provider => (provider === 'alternate'
    ? [{ id: 'text', name: 'Alternate text', inputModalities: ['text'] }, { id: 'vision', name: 'Alternate vision', inputModalities: ['text', 'image'] }]
    : [
      { id: 'text', name: 'Text', inputModalities: ['text'] }, { id: 'text2', name: 'Text 2', inputModalities: ['text'] },
      { id: 'other', name: 'Other', inputModalities: ['text'] }, { id: 'vision', name: 'Vision', inputModalities: ['text', 'image'] },
      { id: 'vision2', name: 'Vision 2', inputModalities: ['text', 'image'] }, { id: 'native', name: 'Native', inputModalities: ['text', 'image'] },
    ])
  await ctx.plugin(ToolsService)
  await ctx.plugin(fsTools, { read: false, write: false, edit: false, readImage: true })
  await ctx.plugin(plugin, values)
  ctx.on('fs/observed', () => { calls.observed++ })
  const agent = { id: 'fixture-agent', ctx, session: Session.create('fixture-agent'), options: selection, model: { current: () => selection } }
  const pipeline = new ToolExecutionPipeline(ctx)
  const signal = new AbortController().signal
  let callIndex = 0
  const run = async (name, args, model = 'text') => {
    const route = typeof model === 'string' ? { provider: 'fixture', model } : model
    selection.provider = route.provider
    selection.model = route.model
    const toolSet = await ctx.tools.resolve({ agent, modelSelection: { ...selection }, signal })
    try {
      const prepared = await pipeline.prepare({ callId: 'fixture-call-' + ++callIndex, name, arguments: args, agent, signal, toolSet })
      return await pipeline.complete(prepared.exec, prepared.kind === 'dispatch' ? await pipeline.dispatch(prepared.exec) : prepared)
    } finally { toolSet.dispose() }
  }
  try {
    const input = createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text: 'Check this screenshot.' }, { type: 'image', attachment }] })
    const admittedTools = await ctx.tools.resolve({ agent, modelSelection: { ...selection }, signal })
    assert.equal(ctx.tools.schemas(agent, admittedTools).some(tool => tool.name === 'inspect_image'), true)
    const admitted = await ctx.waterfall('agent/pre-step', { agent, modelSelection: { ...selection }, messages: [input], signal }, async () => ({ kind: 'enter', messages: [input], startsRequestSeries: true }))
    assert.equal(admitted.startsRequestSeries, true)
    assert.equal(admitted.messages[0], input)
    assert.equal(admitted.messages[1].source.kind, core.HANDLE_SOURCE)
    assert.match(admitted.messages[1].content[0].text, /inspect_image/)
    assert.equal(admitted.messages[1].source.files[0].path, storedPath)
    assert.equal(countVision(), 0)
    assert.deepEqual(calls, { reads: 0, storedReads: 0, saves: 0, observed: 0 })
    for (const message of admitted.messages) agent.session.append('user/message', message, { surfaceOp: 'append' })
    const chunks = []
    for await (const chunk of ctx.llm.stream({ ...selection, messages: agent.session.deriveMessages(), tools: ctx.tools.schemas(agent, admittedTools) })) chunks.push(chunk)
    admittedTools.dispose()
    assert.equal(chunks.some(chunk => chunk.type === 'block-end' && chunk.block.name === 'inspect_image'), true)
    assert.equal(countVision(), 0)
    const firstMain = requests[0]
    assert.equal(firstMain.model, 'text')
    assert.equal(firstMain.messages.some(message => message.content.some(block => block.type === 'image')), false)
    assert.match(firstMain.messages.map(message => message.content.map(block => block.text ?? '').join('\n')).join('\n'), /Image files are available/)
    assert.doesNotMatch(firstMain.messages.map(message => JSON.stringify(message.content)).join('\n'), /HELLO 42/)
    agent.session.append('assistant/message', { turn: 1, step: 1, message: createAssistantMessage({ source: { provider: 'fixture', model: 'text' }, content: [mainCall] }), stream: [] }, { surfaceOp: 'append' })

    const inspected = await run('inspect_image', JSON.parse(mainCall.arguments))
    assert.equal(inspected.isError, false, JSON.stringify(inspected))
    assert.match(inspected.content[0].text, /HELLO 42/)
    assert.equal(inspected.additionalContexts?.length ?? 0, 0)
    assert.equal(inspected.content.some(block => block.type === 'image'), false)
    assert.equal(inspected.meta.imageBridge.request.config.model, 'vision')
    assert.equal(countVision(), 1)
    assert.deepEqual(calls, { reads: 0, storedReads: 1, saves: 0, observed: 0 })
    const helper = requests.find(request => request.model === 'vision')
    assert.equal(helper.maxTokens, 8192)
    assert.equal(helper.messages.length, 1)
    assert.equal(helper.messages[0].content[0].type, 'image')
    const helperText = helper.messages[0].content.find(part => part.type === 'text').text
    assert.match(helperText, /What exact error text is visible\?/)
    assert.doesNotMatch(helperText, /Check this screenshot/)
    assert.equal(helper.tools, undefined)
    const toolMessage = createToolResultMessage({ callId: mainCall.id, content: inspected.content, isError: false })
    agent.session.append('tool/result', { turn: 1, step: 1, message: toolMessage, meta: inspected.meta }, { surfaceOp: 'append' })
    for await (const _chunk of ctx.llm.stream({ ...selection, messages: agent.session.deriveMessages() })) {}
    const secondMain = requests.at(-1)
    assert.equal(secondMain.model, 'text')
    assert.match(secondMain.messages.find(message => message.role === 'tool').content[0].text, /HELLO 42/)
    assert.equal(secondMain.messages.filter(message => message.role === 'user').some(message => message.content.some(block => block.text?.includes('HELLO 42'))), false)
    const resumed = Session.create('fixture-restored', JSON.parse(JSON.stringify(agent.session.snapshotEvents())))
    assert.equal(resumed.deriveMessages().some(message => message.role === 'tool' && message.content[0].text.includes('HELLO 42')), true)
    const unchanged = { kind: 'enter', messages: [] }
    const nextStep = await core.bridgeStep(ctx.llm, plugin.readConfig(plugin.Config(values)), { agent: { session: resumed }, modelSelection: selection, signal }, async () => unchanged, createUserMessage, () => ({ readonlyPath: storedPath }))
    assert.equal(nextStep, unchanged)
    assert.equal(countVision(), 1)

    const followUp = await run('inspect_image', { file_path: storedPath, question: 'Where is that message positioned?' })
    assert.equal(followUp.isError, false)
    assert.equal(followUp.additionalContexts?.length ?? 0, 0)
    assert.equal(countVision(), 2)
    assert.match(requests.at(-1).messages[0].content.find(part => part.type === 'text').text, /Where is that message positioned/)

    const otherRoute = { provider: 'fixture', model: 'text2' }
    const secondInspection = await run('inspect_image', { file_path: storedPath, question: 'What color is the label?' }, otherRoute)
    assert.equal(secondInspection.isError, false, JSON.stringify(secondInspection))
    assert.match(secondInspection.value.answer, /SECOND ROUTE: labels are BLUE 99/)
    assert.deepEqual(secondInspection.value.request.config, { ...secondInspection.value.request.config, provider: 'fixture', model: 'vision2' })
    assert.equal(countVision('vision2'), 1)
    const secondHelper = requests.find(request => request.model === 'vision2')
    assert.equal(secondHelper.maxTokens, 2048)
    assert.equal(secondHelper.messages.length, 1)
    assert.match(secondHelper.messages[0].content.find(part => part.type === 'text').text, /What color is the label\?/)
    assert.doesNotMatch(JSON.stringify(secondHelper.messages), /HELLO 42|previous question|Check this screenshot/)
    const secondToolMessage = createToolResultMessage({ callId: 'second-route-inspection', content: secondInspection.content, isError: false })
    agent.session.append('tool/result', { turn: 1, step: 2, message: secondToolMessage, meta: secondInspection.meta }, { surfaceOp: 'append' })
    const secondResumed = Session.create('fixture-restored-second-route', JSON.parse(JSON.stringify(agent.session.snapshotEvents())))
    const restoredSecond = secondResumed.deriveMessages().find(message => message.role === 'tool' && message.content.some(block => block.text?.includes('SECOND ROUTE')))
    assert.ok(restoredSecond)
    const restoredSecondEvent = secondResumed.snapshotEvents().find(event => event.type === 'tool/result'
      && event.data.message.content.some(block => block.text?.includes('SECOND ROUTE')))
    assert.equal(restoredSecondEvent.data.meta.imageBridge.request.config.model, 'vision2')
    const legacy = await run('read_image', { file_path: storedPath })
    assert.equal(legacy.isError, true)
    assert.match(legacy.content[0].text, /inspect_image/)
    assert.equal(legacy.additionalContexts?.length ?? 0, 0)
    assert.equal(countVision(), 3)
    assert.equal(inspected.value.answer, 'The visible error text is HELLO 42.')
    const local = await run('inspect_image', { file_path: fixturePath, question: 'Read the local diagram title.' })
    assert.equal(local.isError, false)
    assert.equal(calls.reads, 1)
    assert.equal(calls.observed, 1)
    assert.equal(countVision(), 4)

    const beforeDenial = { ...calls, vision: countVision() }
    const release = ctx.tools.guard(() => 'fixture denied')
    const denied = await run('inspect_image', { file_path: storedPath, question })
    assert.equal(denied.isError, true)
    assert.match(denied.content[0].text, /fixture denied/)
    assert.deepEqual({ ...calls, vision: countVision() }, beforeDenial)
    release()
    const malformed = await run('read_image', { file_path: 'fixture.pdf' })
    assert.equal(malformed.isError, true)
    assert.equal(malformed.error.info.code, 'IMAGE_UNSUPPORTED_FORMAT')
    assert.equal(countVision(), 4)
    const forged = await run('inspect_image', { file_path: 'attachment:not-owned', question })
    assert.equal(forged.isError, true)
    assert.equal(countVision(), 4)
    const emptyQuestion = await run('inspect_image', { file_path: storedPath, question: ' ' })
    assert.equal(emptyQuestion.isError, true)
    assert.equal(countVision(), 4)

    const releasePost = ctx.on('tools/post-execute', (_exec, result, _next) => {
      if (!result.isError) assert.match(result.value.answer, /HELLO 42/)
      return Promise.resolve({ kind: 'block', feedback: [{ type: 'text', text: 'fixture post policy blocked' }] })
    })
    const blocked = await run('inspect_image', { file_path: storedPath, question })
    assert.equal(blocked.isError, true)
    assert.match(blocked.content[0].text, /post policy blocked/)
    assert.doesNotMatch(blocked.content[0].text, /HELLO 42/)
    assert.equal(blocked.additionalContexts?.length ?? 0, 0)
    releasePost()
    assert.equal(countVision(), 5)

    const readImage = ctx.attachments.readImage
    ctx.attachments.readImage = async () => { throw new DOMException('fixture deadline', 'TimeoutError') }
    const timedOut = await run('inspect_image', { file_path: storedPath, question })
    assert.equal(timedOut.isError, true)
    assert.match(timedOut.content[0].text, /fixture deadline/)
    assert.equal(countVision(), 5)
    ctx.attachments.readImage = readImage

    const unavailable = await run('inspect_image', { file_path: storedPath, question }, 'other')
    assert.equal(unavailable.isError, true)
    assert.equal(countVision(), 5)
    const native = await run('read_image', { file_path: fixturePath }, 'native')
    assert.equal(native.isError, false)
    assert.equal(native.content.some(block => block.type === 'image'), true)
    assert.equal(countVision(), 5)
    const nativeSet = await ctx.tools.resolve({ agent, modelSelection: { provider: 'fixture', model: 'native' }, signal })
    assert.equal(ctx.tools.schemas(agent, nativeSet).some(tool => tool.name === 'inspect_image'), false)
    nativeSet.dispose()

    const configured = await run('image_bridge_config', { action: 'configure', expectedRevision: 0, settings: { connections: values.connections } })
    assert.equal(configured.isError, false, JSON.stringify(configured))
    assert.equal(configured.value.revision, 1)
    assert.deepEqual(storedConfig.targets, [])
    assert.equal(storedConfig.vision, null)
    const saved = plugin.readConfig(plugin.Config(JSON.parse(JSON.stringify(storedConfig))))
    assert.deepEqual(saved.connections, values.connections)
    assert.deepEqual(saved.visionTokenLimits, values.visionTokenLimits)
    assert.equal(settingsStore.lastOps.length, 5)
    const tokens = await run('image_bridge_config', { action: 'configure', expectedRevision: 1, settings: { visionTokenLimits: values.visionTokenLimits } })
    assert.equal(tokens.isError, false, JSON.stringify(tokens))
    assert.deepEqual(plugin.readConfig(plugin.Config(storedConfig)).visionTokenLimits, values.visionTokenLimits)
    const badTokens = await run('image_bridge_config', { action: 'configure', expectedRevision: 2, settings: { visionTokenLimits: [values.visionTokenLimits[0], values.visionTokenLimits[0]] } })
    assert.equal(badTokens.isError, true)
    assert.match(badTokens.content[0].text, /only one output token limit/)
    assert.equal(settingsStore.revision, 2)
    const duplicate = await run('image_bridge_config', { action: 'configure', expectedRevision: 2, settings: { connections: [values.connections[0], values.connections[0]] } })
    assert.equal(duplicate.isError, true)
    assert.match(duplicate.content[0].text, /only one vision bridge/)
    assert.equal(settingsStore.revision, 2)
    const stale = await run('image_bridge_config', { action: 'configure', expectedRevision: 0, settings: { connections: [] } })
    assert.equal(stale.isError, true)
    assert.equal(settingsStore.revision, 2)
    const reconnected = [{ target: values.connections[0].target, vision: values.connections[1].vision }, values.connections[1]]
    const replaced = await run('image_bridge_config', { action: 'configure', expectedRevision: 2, settings: { connections: reconnected } })
    assert.equal(replaced.isError, false, JSON.stringify(replaced))
    assert.deepEqual(core.visionFor(plugin.readConfig(plugin.Config(storedConfig)), values.connections[0].target), values.connections[1].vision)
    const cleared = await run('image_bridge_config', { action: 'configure', expectedRevision: 3, settings: { connections: [] } })
    assert.equal(cleared.isError, false, JSON.stringify(cleared))
    assert.deepEqual(plugin.readConfig(plugin.Config(storedConfig)).connections, [])
    assert.equal(core.selectedRoute(plugin.readConfig(plugin.Config(storedConfig)), values.connections[0].target), false)
    assert.equal(countVision(), 5)
  } finally { await ctx.fiber.dispose() }
  console.log('DSH blueprint integration passed: independent vision routes, per-vision-model output limits, zero automatic vision calls, isolated image questions, restored tool evidence, legacy migration, atomic reconnect/disconnect, revision conflicts and permission/post-policy guards.')
})().catch(error => { console.error(error); process.exitCode = 1 })
