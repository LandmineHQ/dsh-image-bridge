/** Adversarial state transitions against the installed DSH Config, AgentModel, tools and pipeline.
 * Run with DSH_NODE_EXECUTABLE and ELECTRON_RUN_AS_NODE=1 on Desktop. No external requests.
 */
const { registerHooks } = require('node:module')
const { pathToFileURL } = require('node:url')
const path = require('node:path')
const assert = require('node:assert/strict')
if (!process.env.DSH_INSTALL_DIR) throw new Error('DSH_INSTALL_DIR is required.')
const anchor = pathToFileURL(path.join(process.env.DSH_INSTALL_DIR, 'package.json')).href
registerHooks({ resolve(specifier, context, next) {
  try { return next(specifier, context) } catch (error) {
    if (!specifier.startsWith('@deepseek-ai/')) throw error
    return next(specifier, { ...context, parentURL: anchor })
  }
} })
;(async () => {
  const { Context } = await import('@deepseek-ai/cordis')
  const { updateVolatile } = await import('@deepseek-ai/cosmokit')
  const { Session } = await import('@deepseek-ai/dsh-session')
  const { AgentModel, modelSelectionProjectionDefinition: projection } = await import('@deepseek-ai/dsh-agent')
  const { ToolsService } = await import('@deepseek-ai/dsh-tools')
  const { ToolExecutionPipeline } = await import('@deepseek-ai/dsh-tools/pipeline')
  const { LlmRuntime, LlmAdapter, createUserMessage } = await import('@deepseek-ai/dsh-llm')
  const plugin = await import(pathToFileURL(path.resolve(__dirname, '..', 'index.js')).href)
  const core = await import(pathToFileURL(path.resolve(__dirname, '..', 'bridge.js')).href)
  const A = { provider: 'main', model: 'text-a' }, B = { provider: 'main', model: 'text-b' }
  const N = { provider: 'main', model: 'native' }, U = { provider: 'main', model: 'unmapped' }
  const VA = { provider: 'vision-a', model: 'reader' }, VB = { provider: 'vision-b', model: 'reader' }
  const edge = (target, vision) => ({ target, vision })
  const initial = { connections: [edge(A, VA), edge(B, VB)], timeoutMs: 1000 }
  const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
  const image = { attachmentId: 'sha256:' + 'b'.repeat(64), mediaType: 'image/png', bytes: 8, width: 1, height: 1, name: 'image.png' }
  const args = { file_path: `attachment:${image.attachmentId}`, question: 'Read this label.' }
  const clone = value => JSON.parse(JSON.stringify(value))
  const deferred = () => Promise.withResolvers()
  const deadline = async (promise, ms = 3000) => {
    let timer
    try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Boundary test timed out')), ms) })]) }
    finally { clearTimeout(timer) }
  }
  const passed = [], failed = []
  async function check(name, body) {
    try { await deadline(body(), 6000); passed.push(name); console.log(`PASS ${name}`) }
    catch (error) { failed.push(name); console.error(`FAIL ${name}\n${error.stack ?? error}`) }
  }
  async function fixture(raw = initial) {
    const ctx = new Context(), requests = [], controls = { resolve: null, stream: null, read: null, io: null, catalog: null, write: null }
    const counts = { read: 0, fs: 0 }, modalities = new Map(), stages = []
    const stage = async (name, signal) => { stages.push(name); if (controls.io) await controls.io(name, signal); signal?.throwIfAborted() }
    let config, source = clone(raw), revision = 0, index = 0
    ctx.provide('systemPrompt', { tools: () => () => {} })
    ctx.provide('fs', {
      resolve: async (input, options) => { counts.fs++; await stage('resolve', options.signal); return { targetKey: input, displayPath: input } },
      stat: async (_target, signal) => { await stage('stat', signal); return { type: 'file', size: 8, version: 'v1' } },
      processPath: target => target.displayPath,
      processPathFromHostPath: hostPath => hostPath,
      readBytes: async (_target, signal) => { await stage('bytes', signal); return png },
    })
    ctx.provide('attachments', {
      imageLimits: { maxImageBytes: 1024, maxMessageImageBytes: 1024, mediaTypes: ['image/png'] },
      imageHostPath: () => path.resolve('boundary-image.png'),
      saveImage: async () => { await stage('save'); return image },
      readImage: async (ref, signal) => { counts.read++; if (controls.read) await controls.read(ref, signal); signal.throwIfAborted(); return { ref, data: png } },
    })
    ctx.provide('workingDirectory', { ensure: async (_agent, signal) => { await stage('directory', signal); return path.resolve('fixture') } })
    await ctx.plugin(LlmRuntime)
    class Adapter extends LlmAdapter {
      constructor(generation) { super(); this.generation = generation }
      async resolveModel(provider, model, signal) {
        if (controls.resolve) await controls.resolve({ provider, model }, signal)
        const key = core.routeKey({ provider, model })
        const inputModalities = modalities.has(key) ? modalities.get(key)
          : provider.startsWith('vision') || model === 'native' ? ['text', 'image'] : ['text']
        return { provider, id: model, name: model, ...inputModalities === undefined ? {} : { inputModalities } }
      }
      async *stream(options) {
        requests.push(options)
        if (controls.stream) await controls.stream(options)
        options.signal?.throwIfAborted()
        yield { type: 'text-delta', index: 0, text: `answer:${options.provider}/${options.model}:generation-${this.generation}` }
        yield { type: 'finish', reason: { kind: 'stop' } }
      }
    }
    const adapter = new Adapter(1)
    let registration = ctx.llm.registerAdapter(['main', 'other-main', 'vision-a', 'vision-b'], adapter)
    ctx.llm.listProviders = () => ['main', 'other-main', 'vision-a', 'vision-b'].map(id => ({ id, name: id }))
    ctx.llm.listModels = async provider => {
      if (controls.catalog) await controls.catalog(provider)
      return (provider.startsWith('vision') ? ['reader'] : ['text-a', 'text-b', 'native', 'unmapped'])
        .map(id => ({ id, name: id, inputModalities: provider.startsWith('vision') || id === 'native' ? ['text', 'image'] : ['text'] }))
    }
    const update = patch => {
      source = { ...source, ...clone(patch) }
      const validated = plugin.Config(source)
      for (const key of Object.keys(validated)) updateVolatile(config[key], validated[key])
    }
    ctx.provide('settings', {
      describe: () => [{ ns: 'image-bridge', revision }],
      mutate: async (namespace, ops, expectedRevision) => {
        assert.equal(namespace, 'image-bridge')
        if (controls.write) await controls.write()
        if (expectedRevision !== revision) throw new Error('revision conflict')
        const patch = {}
        for (const op of ops) { assert.equal(op.op, 'set'); assert.equal(op.path.length, 1); patch[op.path[0]] = op.value }
        update(patch)
        revision++
      },
    })
    await ctx.plugin(ToolsService)
    const owner = await ctx.plugin({ ...plugin, apply(scope, values) { config = values; return plugin.apply(scope, values) } }, source)
    const pipeline = new ToolExecutionPipeline(ctx)
    const makeAgent = (id, hasImage = true) => {
      const session = Session.create(id)
      if (hasImage) session.append('user/message', createUserMessage({ content: [{ type: 'image', attachment: image }], source: { kind: 'user' } }), { surfaceOp: 'append' })
      const stateOf = () => session.snapshotEvents().reduce((state, event) => projection.apply(state, event), projection.init())
      const agent = { id, ctx, session, options: { ...A } }
      agent.model = new AgentModel(stateOf, session, agent.options)
      return agent
    }
    const agent = makeAgent('boundary-session')
    const header = (target, subject = agent) => subject.session.append('request/header', { header: { config: { ...target } }, reason: subject.session.requestHeader() ? 'change' : 'initial' })
    const admit = (subject = agent, signal = new AbortController().signal) => ctx.tools.resolve({ agent: subject, modelSelection: subject.model.current(), signal })
    const run = async (name = 'inspect_image', input = args, options = {}) => {
      const subject = options.agent ?? agent, signal = options.signal ?? new AbortController().signal
      const tools = options.tools ?? await admit(subject, signal)
      try {
        const prep = await pipeline.prepare({ callId: `boundary-call-${++index}`, name, arguments: input, agent: subject, signal, toolSet: tools })
        return await pipeline.complete(prep.exec, prep.kind === 'dispatch' ? await pipeline.dispatch(prep.exec) : prep)
      } finally { if (!options.tools) tools.dispose() }
    }
    const hasTool = async () => { const tools = await admit(); try { return ctx.tools.schemas(agent, tools).some(row => row.name === 'inspect_image') } finally { tools.dispose() } }
    return { ctx, owner, config: () => config, agent, requests, counts, stages, controls, modalities, update, header, makeAgent, admit, run, hasTool,
      replaceAdapter() { registration(); registration = ctx.llm.registerAdapter(['main', 'other-main', 'vision-a', 'vision-b'], new Adapter(2)) },
      get revision() { return revision }, async close() { await ctx.fiber.dispose() } }
  }
  async function using(body, values) { const f = await fixture(values); try { await body(f) } finally { await f.close() } }
  const successful = result => assert.equal(result.isError, false, JSON.stringify(result))
  const refused = result => assert.equal(result.isError, true, JSON.stringify(result))

  await check('same session A -> B -> native -> unmapped -> A follows each logged request', () => using(async f => {
    for (const [target, vision] of [[A, VA], [B, VB], [N, null], [U, null], [A, VA]]) {
      f.agent.model.select(target)
      f.header(target)
      const before = f.requests.length
      assert.equal(await f.hasTool(), vision !== null)
      const result = await f.run()
      if (vision) { successful(result); assert.equal(result.value.request.config.provider, vision.provider) }
      else { refused(result); assert.equal(f.requests.length, before) }
    }
  }))
  await check('pending model switch keeps current request route until the next logged header', () => using(async f => {
    f.header(A)
    f.agent.model.select(B)
    assert.deepEqual(f.agent.model.current(), B)
    const current = await f.run()
    successful(current); assert.equal(current.value.request.config.provider, VA.provider)
    f.header(B)
    const next = await f.run()
    successful(next); assert.equal(next.value.request.config.provider, VB.provider)
  }))
  await check('provider identity separates same-named models after an in-session switch', () => using(async f => {
    const other = { provider: 'other-main', model: A.model }
    f.update({ connections: [edge(A, VA), edge(other, VB)] })
    f.agent.model.select(other); f.header(other)
    const result = await f.run(); successful(result)
    assert.equal(result.value.request.config.provider, VB.provider)
  }))
  await check('a tool admitted earlier is denied after bridge disable before dispatch', () => using(async f => {
    f.header(A)
    const tools = await f.admit()
    try { f.update({ enabled: false }); refused(await f.run('inspect_image', args, { tools })); assert.equal(f.requests.length, 0); assert.equal(f.counts.read, 0) }
    finally { tools.dispose() }
  }))
  await check('disconnect never revives legacy settings for an already admitted tool', () => using(async f => {
    f.header(A)
    const tools = await f.admit()
    try {
      f.update({ connections: [], targets: [A], vision: VA })
      refused(await f.run('inspect_image', args, { tools })); assert.equal(f.requests.length, 0)
    } finally { tools.dispose() }
  }))
  await check('changed main capability is rechecked before any image is loaded', () => using(async f => {
    f.header(A)
    const tools = await f.admit()
    try { f.modalities.set(core.routeKey(A), ['text', 'image']); refused(await f.run('inspect_image', args, { tools })); assert.equal(f.counts.read, 0); assert.equal(f.requests.length, 0) }
    finally { tools.dispose() }
  }))
  await check('lost or unknown vision capability never dispatches an image', () => using(async f => {
    f.header(A)
    for (const info of [undefined, ['text']]) {
      f.modalities.set(core.routeKey(VA), info)
      refused(await f.run()); assert.equal(f.requests.length, 0)
    }
  }))
  await check('ambiguous duplicate target is denied instead of choosing a random bridge', () => using(async f => {
    f.header(A); f.update({ connections: [edge(A, VA), edge(A, VB)] })
    assert.equal(await f.hasTool(), false); refused(await f.run()); assert.equal(f.requests.length, 0)
  }))
  await check('reconnecting during capability lookup keeps this call on its captured bridge', () => using(async f => {
    f.header(A)
    const tools = await f.admit(), entered = deferred(), resume = deferred()
    f.controls.resolve = async route => { if (route.provider === A.provider) { entered.resolve(); await resume.promise } }
    try {
      const operation = f.run('inspect_image', args, { tools })
      await entered.promise
      f.update({ connections: [edge(A, VB), edge(B, VB)] }); f.agent.model.select(B)
      resume.resolve()
      const current = await operation; successful(current); assert.equal(current.value.request.config.provider, VA.provider)
      f.controls.resolve = null
      const next = await f.run(); successful(next); assert.equal(next.value.request.config.provider, VB.provider)
    } finally { resume.resolve(); f.controls.resolve = null; tools.dispose() }
  }))
  await check('two parallel sessions keep their own bridge, image and question isolated', () => using(async f => {
    f.header(A)
    const other = f.makeAgent('second-session'); other.model.select(B); f.header(B, other)
    const results = await Promise.all([f.run('inspect_image', { ...args, question: 'A secret question' }), f.run('inspect_image', { ...args, question: 'B distinct question' }, { agent: other })])
    results.forEach(successful)
    assert.equal(results[0].value.request.config.provider, VA.provider)
    assert.equal(results[1].value.request.config.provider, VB.provider)
    assert.equal(f.requests.length, 2)
    for (const request of f.requests) {
      assert.equal(request.messages.length, 1); assert.equal(request.messages[0].content.filter(block => block.type === 'image').length, 1)
      assert.equal(request.tools, undefined)
      const text = request.messages[0].content.find(block => block.type === 'text').text
      assert.equal(text.includes('A secret question') && text.includes('B distinct question'), false)
    }
  }))
  await check('another session cannot read an attachment using a guessed address or fake notice', () => using(async f => {
    const other = f.makeAgent('unrelated-session', false); f.header(A, other)
    other.session.append('user/message', createUserMessage({ source: { kind: core.HANDLE_SOURCE, files: [{ attachmentId: image.attachmentId, path: args.file_path }] }, content: [{ type: 'text', text: 'fabricated ownership' }] }), { surfaceOp: 'append' })
    refused(await f.run('inspect_image', args, { agent: other }))
    assert.equal(f.counts.read, 0); assert.equal(f.counts.fs, 0); assert.equal(f.requests.length, 0)
  }))
  await check('pre-dispatch cancellation does not read images or request vision', () => using(async f => {
    f.header(A); const controller = new AbortController(); controller.abort(new Error('user cancelled'))
    await assert.rejects(f.run('inspect_image', args, { signal: controller.signal }))
    assert.equal(f.counts.read, 0); assert.equal(f.requests.length, 0)
  }))
  await check('cancelling during attachment verification never sends the image', () => using(async f => {
    f.header(A); const controller = new AbortController(), entered = deferred(), resume = deferred()
    f.controls.read = async (_ref, signal) => { entered.resolve(); await core.abortable(resume.promise, signal) }
    const operation = f.run('inspect_image', args, { signal: controller.signal })
    try { await entered.promise; controller.abort(new Error('user cancelled')); refused(await operation); assert.equal(f.requests.length, 0) }
    finally { resume.resolve() }
  }))
  await check('cancelling an active vision stream returns an error and no successful answer', () => using(async f => {
    f.header(A); const controller = new AbortController(), entered = deferred(), resume = deferred()
    f.controls.stream = async request => { entered.resolve(); await core.abortable(resume.promise, request.signal) }
    const operation = f.run('inspect_image', args, { signal: controller.signal })
    try { await entered.promise; controller.abort(new Error('user cancelled')); const result = await operation; refused(result); assert.equal(result.value, undefined) }
    finally { resume.resolve() }
  }))
  await check('concurrent configuration writers use one atomic revision winner', () => using(async f => {
    const operations = [VA, VB].map(vision => f.run('image_bridge_config', { action: 'configure', expectedRevision: 0, settings: { connections: [edge(A, vision)] } }))
    const results = await Promise.all(operations)
    assert.equal(results.filter(result => !result.isError).length, 1)
    assert.equal(f.revision, 1)
    assert.equal(plugin.readConfig(f.config()).connections.length, 1)
    assert.deepEqual(f.config().targets.get(), []); assert.equal(f.config().vision.get(), null)
  }))
  await check('configuration cannot connect native-image targets or text-only vision endpoints', () => using(async f => {
    for (const connection of [edge(N, VA), edge(A, B)]) {
      refused(await f.run('image_bridge_config', { action: 'configure', expectedRevision: 0, settings: { connections: [connection] } }))
      assert.equal(f.revision, 0); assert.equal(f.requests.length, 0)
    }
  }))
  await check('plugin unload aborts active vision and drains its tracked invocation', () => using(async f => {
    f.header(A); const entered = deferred(), resume = deferred()
    f.controls.stream = async request => { entered.resolve(); await core.abortable(resume.promise, request.signal) }
    const operation = f.run()
    try { await entered.promise; await deadline(f.owner.dispose()); refused(await operation); assert.equal(f.requests.length, 1) }
    finally { resume.resolve() }
  }))
  await check('unload does not wait forever for an attachment backend that ignores cancellation', () => using(async f => {
    f.header(A); const entered = deferred(), resume = deferred()
    f.controls.read = async () => { entered.resolve(); await resume.promise }
    const operation = f.run()
    let unload
    try {
      await entered.promise
      unload = f.owner.dispose()
      await deadline(unload, 250)
      refused(await deadline(operation, 250))
      assert.equal(f.requests.length, 0)
    } finally { resume.resolve(); if (unload) await unload; await operation }
  }))
  await check('restored sessions retain the logged route until the next pending model request', () => using(async f => {
    f.header(A); f.agent.model.select(B)
    const session = Session.create('boundary-restored', JSON.parse(JSON.stringify(f.agent.session.snapshotEvents())))
    const subject = { id: 'boundary-restored', ctx: f.ctx, session, options: { ...A } }
    const stateOf = () => session.snapshotEvents().reduce((state, event) => projection.apply(state, event), projection.init())
    subject.model = new AgentModel(stateOf, session, subject.options)
    assert.deepEqual(subject.model.current(), B)
    const before = await f.run('inspect_image', args, { agent: subject })
    successful(before); assert.equal(before.value.request.config.provider, VA.provider)
    f.header(B, subject)
    const after = await f.run('inspect_image', args, { agent: subject })
    successful(after); assert.equal(after.value.request.config.provider, VB.provider)
  }))
  await check('adapter replacement during prepare never mixes the old and new request bindings', () => using(async f => {
    f.header(A)
    const entered = deferred(), resume = deferred()
    f.controls.resolve = async route => { if (route.provider === VA.provider) { entered.resolve(); await resume.promise } }
    const operation = f.run()
    try {
      await entered.promise
      f.replaceAdapter()
      f.controls.resolve = null
      resume.resolve()
      const before = await operation; successful(before)
      // One registration served the whole request: the answer's route and generation never disagree.
      assert.match(before.value.answer, /^answer:vision-a\/reader:generation-[12]$/)
      assert.equal(before.value.request.config.provider, VA.provider)
      assert.equal(before.value.request.config.model, VA.model)
      assert.equal(f.requests.length, 1)
      const after = await f.run(); successful(after)
      assert.match(after.value.answer, /generation-2$/)
    } finally { resume.resolve(); await operation }
  }))
  await check('adapter replacement during streaming keeps the in-flight answer on its original generation', () => using(async f => {
    f.header(A)
    const entered = deferred(), resume = deferred()
    f.controls.stream = async options => { if (options.provider === VA.provider) { entered.resolve(); await resume.promise } }
    const operation = f.run()
    try {
      await entered.promise
      f.replaceAdapter()
      resume.resolve()
      const before = await operation; successful(before)
      assert.match(before.value.answer, /^answer:vision-a\/reader:generation-1$/)
      assert.equal(f.requests.length, 1)
    } finally { resume.resolve(); await operation }
  }))
  for (const blocked of ['directory', 'resolve', 'stat', 'bytes', 'save']) {
    await check(`cancellation during ${blocked} prevents every later image or vision stage`, () => using(async f => {
      f.header(A)
      const entered = deferred(), resume = deferred(), controller = new AbortController()
      f.controls.io = async name => { if (name === blocked) { entered.resolve(); await resume.promise } }
      const operation = f.run('inspect_image', { file_path: path.resolve('unowned-fixture.png'), question: 'Read the label.' }, { signal: controller.signal })
      try {
        await entered.promise
        controller.abort(new DOMException('fixture cancel', 'AbortError'))
        refused(await deadline(operation, 250))
        assert.equal(f.stages.at(-1), blocked)
        assert.equal(f.requests.length, 0)
        resume.resolve()
        await new Promise(resolve => setImmediate(resolve))
        assert.equal(f.stages.at(-1), blocked)
        assert.equal(f.requests.length, 0)
      } finally { resume.resolve(); await operation }
    }))
  }
  await check('unload also releases a pending pre-step middleware continuation', () => using(async f => {
    const entered = deferred(), resume = deferred(), signal = new AbortController().signal
    const operation = f.ctx.waterfall('agent/pre-step', { agent: f.agent, modelSelection: A, messages: [], signal }, async () => {
      entered.resolve(); await resume.promise
      return { kind: 'enter', messages: [], startsRequestSeries: true }
    }).then(() => { throw new Error('Cancelled pre-step should not succeed') }, error => error)
    let unload
    try {
      await entered.promise
      unload = f.owner.dispose()
      await deadline(unload, 250)
      assert.match((await deadline(operation, 250)).message, /unloaded/)
      assert.equal(f.requests.length, 0)
    } finally { resume.resolve(); await operation; if (unload) await unload }
  }))
  await check('unload releases the native read_image guidance hook without waiting on native I/O', () => using(async f => {
    f.header(A)
    const entered = deferred(), resume = deferred()
    const tools = await f.admit()
    // The capability lookup hangs after admission, so the hook must still settle on unload.
    f.controls.resolve = async route => { if (route.provider === A.provider && route.model === A.model) { entered.resolve(); await resume.promise } }
    const operation = f.run('read_image', { file_path: path.resolve('fixture.png') }, { tools })
    let unload
    try {
      await entered.promise
      unload = f.owner.dispose()
      await deadline(unload, 250)
      const result = await deadline(operation, 250)
      refused(result); assert.match(result.error.message, /unloaded/)
      assert.equal(f.requests.length, 0)
    } finally {
      resume.resolve(); await operation
      try { tools.dispose() } catch {}
      if (unload) await unload
    }
  }))
  await check('historical image paths survive filesystem remapping without reading a same-named local file', () => using(async f => {
    f.header(A)
    const oldPath = path.resolve('old-world-image.png')
    f.agent.session.append('user/message', createUserMessage({
      source: { kind: core.HANDLE_SOURCE, files: [{ attachmentId: image.attachmentId, path: oldPath }] },
      content: [{ type: 'text', text: 'An image path announced before changing execution worlds.' }],
    }), { surfaceOp: 'append' })
    f.ctx.attachments.imageHostPath = () => path.resolve('new-world-image.png')
    const result = await f.run('inspect_image', { file_path: oldPath, question: 'Read the original image.' })
    successful(result)
    assert.equal(f.counts.read, 1)
    assert.equal(f.counts.fs, 0)
    assert.deepEqual(f.stages, [])
    assert.equal(result.value.request.attachments[0].attachmentId, image.attachmentId)
  }))
  await check('a bridged text-only model admits image prompts and keeps its native capability', () => using(async f => {
    f.header(A)
    const admitted = await f.ctx.llm.resolveModelInfo(A.provider, A.model)
    assert.equal(admitted.inputModalities.includes('image'), true)
    // The bridge's own gate still treats the provider capability as text-only.
    assert.equal(await f.hasTool(), true)
    const untouched = await f.ctx.llm.resolveModelInfo(U.provider, U.model)
    assert.deepEqual(untouched.inputModalities, ['text'])
    f.update({ connections: [] })
    const disconnected = await f.ctx.llm.resolveModelInfo(A.provider, A.model)
    assert.deepEqual(disconnected.inputModalities, ['text'])
    assert.equal(await f.hasTool(), false)
  }))
  await check('read_image hands a bridged route to inspect_image, including extensionless attachment paths', () => using(async f => {
    f.header(A)
    const remove = f.ctx.tools.register({
      name: 'read_image', description: 'Boundary native reader.',
      parameters: { type: 'object', properties: { file_path: { type: 'string' } }, required: ['file_path'] },
      output: { schema: { type: 'object', additionalProperties: true }, render: (_args, value) => value?.content ?? [{ type: 'text', text: 'Native reader.' }] },
      execute: async args => {
        if (/[.](png|jpe?g|webp|gif)$/i.test(args.file_path) || args.file_path.includes('objects')) return { content: [{ type: 'image', attachment: image }] }
        throw new Error('unsupported format')
      },
    })
    try {
      const extensionless = await f.run('read_image', { file_path: path.join('attachments', 'objects', '7f', 'abc') })
      refused(extensionless)
      assert.equal(extensionless.error.info.code, 'IMAGE_UNSUPPORTED_MODEL')
      assert.match(extensionless.error.message, /inspect_image/)
      const pdf = await f.run('read_image', { file_path: path.resolve('notes.pdf') })
      refused(pdf); assert.match(pdf.error.message, /unsupported format/)
      const nativeAgent = f.makeAgent('native-reader')
      f.header(N, nativeAgent)
      const direct = await f.run('read_image', { file_path: path.join('attachments', 'objects', '7f', 'abc') }, { agent: nativeAgent })
      successful(direct)
      assert.equal(direct.content.some(block => block.type === 'image'), true)
    } finally { remove() }
  }))
  await check('a reloaded generation unwraps the admission override instead of nesting it', () => using(async f => {
    f.header(A)
    const reloaded = await import(pathToFileURL(path.resolve(__dirname, '..', 'index.js')).href + '?generation=2')
    const second = await f.ctx.plugin(reloaded, clone(initial))
    try {
      assert.equal((await f.ctx.llm.resolveModelInfo(A.provider, A.model)).inputModalities.includes('image'), true)
      await f.owner.dispose()
      assert.equal(await f.hasTool(), true)
      assert.equal((await f.ctx.llm.resolveModelInfo(A.provider, A.model)).inputModalities.includes('image'), true)
      // The superseded generation must still produce the file notice after the reload.
      const decision = { kind: 'enter', messages: [] }
      const stepped = await f.ctx.waterfall('agent/pre-step', { agent: f.agent, modelSelection: A, messages: [], signal: new AbortController().signal }, async () => decision)
      assert.equal(stepped.messages.some(message => message.source?.kind === core.HANDLE_SOURCE), true)
    } finally { await second.dispose() }
    assert.deepEqual((await f.ctx.llm.resolveModelInfo(A.provider, A.model)).inputModalities, ['text'])
  }))
  await check('a leftover shared limit above the old default keeps its value until re-saved', () => using(async f => {
    f.update({ maxTokens: 8192 })
    assert.deepEqual(plugin.readConfig(f.config()).visionTokenLimits.map(item => item.maxTokens), [8192, 8192])
    assert.equal((await f.ctx.llm.resolveModelInfo(A.provider, A.model)).inputModalities.includes('image'), true)
  }))
  await check('an unreadable capability still refuses image bytes for a bridged route', () => using(async f => {
    f.header(A)
    const remove = f.ctx.tools.register({
      name: 'read_image', description: 'Boundary native reader.',
      parameters: { type: 'object', properties: { file_path: { type: 'string' } }, required: ['file_path'] },
      output: { schema: { type: 'object', additionalProperties: true }, render: (_args, value) => value?.content ?? [{ type: 'text', text: 'Native reader.' }] },
      execute: async () => ({ content: [{ type: 'image', attachment: image }] }),
    })
    const tools = await f.admit()
    f.controls.resolve = async route => { if (route.provider === A.provider && route.model === A.model) throw new Error('capability unavailable') }
    try {
      const result = await f.run('read_image', { file_path: path.join('attachments', 'objects', '7f', 'abc') }, { tools })
      refused(result); assert.equal(result.error.info.code, 'IMAGE_UNSUPPORTED_MODEL')
    } finally {
      f.controls.resolve = null
      try { tools.dispose() } catch {}
      remove()
    }
  }))
  await check('a native read_image success without image content passes through untouched', () => using(async f => {
    f.header(A)
    const remove = f.ctx.tools.register({
      name: 'read_image', description: 'Boundary native reader.',
      parameters: { type: 'object', properties: { file_path: { type: 'string' } }, required: ['file_path'] },
      output: { schema: { type: 'object', additionalProperties: true }, render: (_args, value) => value?.content ?? [{ type: 'text', text: 'Native reader.' }] },
      execute: async () => ({ content: [{ type: 'text', text: 'metadata only' }] }),
    })
    try {
      const result = await f.run('read_image', { file_path: path.join('attachments', 'objects', '7f', 'abc') })
      successful(result)
      assert.match(result.content[0].text, /metadata only/)
    } finally { remove() }
  }))
  await check('a poisoned recorded resolver is replaced instead of hiding the tool', () => using(async f => {
    f.header(A)
    const service = f.ctx.llm
    const base = service.resolveModelInfo
    const poisoned = async (provider, model, signal) => ({ ...(await base.call(service, provider, model, signal)), inputModalities: ['text', 'image'] })
    Object.defineProperty(poisoned, Symbol.for('dsh-image-bridge.native-resolve'), { value: base })
    service[Symbol.for('dsh-image-bridge.native-base')] = poisoned
    const reloaded = await import(pathToFileURL(path.resolve(__dirname, '..', 'index.js')).href + '?generation=3')
    const fiber = await f.ctx.plugin(reloaded, clone(initial))
    try {
      assert.equal(await f.hasTool(), true)
      assert.deepEqual((await f.ctx.llm.resolveModelInfo(A.provider, A.model)).inputModalities, ['text', 'image'])
    } finally { await fiber.dispose() }
  }))
  console.log(JSON.stringify({ suite: 'DSH state-transition boundaries', passed: passed.length, failed: failed.length, cases: passed }, null, 2))
  if (failed.length) throw new Error(`${failed.length} boundary case(s) failed: ${failed.join('; ')}`)
})().catch(error => { console.error(error); process.exitCode = 1 })
