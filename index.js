import z from '@deepseek-ai/schemastery'
import { Context } from '@deepseek-ai/cordis'
import { createUserMessage, resolveImageAttachmentAccess } from '@deepseek-ai/dsh-llm'
import { AgentToolRegistry } from '@deepseek-ai/dsh-tools/pipeline'
import { bridgeStep, modelCatalog, CATALOG_PATH, routeKey, validRoute, selectedRoute, connectionsFor, visionFor, isTextOnly, askImage, inspectionContent, abortable, bridgedModalities, isImagePath, MAX_INSPECTION_IMAGES } from './bridge.js'
import { loadInspectionImage } from './read-image.js'

export const name = 'image-bridge'
export const inject = ['llm']
/** Marks the admission wrapper and carries the provider's own capability lookup. */
const NATIVE_RESOLVE = Symbol.for('dsh-image-bridge.native-resolve')
/** Holds the provider's own resolver on the service, immune to generation churn. */
const NATIVE_BASE = Symbol.for('dsh-image-bridge.native-base')
/** Holds the live generation for one context so a reload supersedes its predecessor. */
const GENERATION = Symbol.for('dsh-image-bridge.generation')
const route = () => z.object({ provider: z.string().min(1).required(), model: z.string().min(1).required() })
export const Config = z.object({
  enabled: z.boolean().default(true).description('Enable on-demand image inspection for connected text-only models.').volatile(),
  connections: z.array(z.object({ target: route().required(), vision: route().required() }).required()).default(null)
    .description('Blueprint connections from each text-only main model to its own image-capable vision model. An empty array disconnects all models.').volatile(),
  targets: z.array(route()).default([]).description('Legacy targets, used only while connections is null.').volatile(),
  vision: route().default(null).description('Legacy shared vision model, used only while connections is null.').volatile(),
  visionTokenLimits: z.array(z.object({ vision: route().required(), maxTokens: z.number().step(1).min(1).max(1000000).required() }).required()).default(null)
    .description('Optional output token limit overrides keyed by exact vision provider/model; otherwise use the provider default or 4096.').volatile(),
  maxTokens: z.number().step(1).min(256).max(16384).default(null)
    .description('Legacy shared output limit; read until replaced by per-model limits, then cleared on save.').volatile(),
  timeoutMs: z.number().step(1).min(1000).max(300000).default(120000).description('Deadline for each vision request in milliseconds.').volatile(),
})

export function readConfig(config) {
  const values = Object.fromEntries(['enabled', 'connections', 'targets', 'vision', 'visionTokenLimits', 'maxTokens', 'timeoutMs'].map(field => [field, config[field].get()]))
  const connections = connectionsFor(values)
  // A legacy shared limit is carried over only when it differs from the old built-in
  // default, which is what an untouched install holds; a value the user actually chose
  // keeps its behavior. Per-model limits otherwise come from the provider default.
  const legacyLimit = Number.isSafeInteger(values.maxTokens) && values.maxTokens >= 256 && values.maxTokens !== 4096
  const declared = Array.isArray(values.visionTokenLimits)
    ? values.visionTokenLimits.map(item => ({ vision: { ...item.vision }, maxTokens: item.maxTokens }))
    : []
  const visionTokenLimits = declared.length > 0
    ? [...new Map(declared.map(item => [routeKey(item.vision), item])).values()]
    : legacyLimit
      ? [...new Map(connections.filter(connection => validRoute(connection?.vision)).map(connection => [routeKey(connection.vision), connection.vision])).values()]
        .map(vision => ({ vision: { ...vision }, maxTokens: values.maxTokens }))
      : []
  return {
    enabled: values.enabled,
    connections: connections.map(connection => ({ target: { ...connection.target }, vision: { ...connection.vision } })),
    visionTokenLimits,
    timeoutMs: values.timeoutMs,
  }
}

/** One live generation per context; a reloaded generation supersedes the previous. */
function claimGeneration(ctx) {
  // Scoped contexts are distinct objects, so the lease lives on the root context.
  // Cordis 4 exposes it through the `Context.root` symbol; the `root` property is
  // an injected service slot now and throws without a matching `inject` entry.
  const host = ctx[Context.root] ?? ctx
  const previous = host[GENERATION]
  const token = { handles: [] }
  Object.defineProperty(host, GENERATION, { value: token, configurable: true, writable: true })
  // Release what the superseded generation still holds: its listeners go inert on
  // their own, but a still-registered tool name would reject the new registration.
  if (previous) for (const release of previous.handles.splice(0)) { try { release() } catch { /* already disposed */ } }
  return {
    current: () => host[GENERATION] === token,
    hold: release => { token.handles.push(release); return release },
    release: () => { if (host[GENERATION] === token) delete host[GENERATION] },
  }
}

/** Both the page and the configuration tool write through DSH's revisioned settings service. */
export function apply(ctx, config) {
  const lifetime = new AbortController()
  const generation = claimGeneration(ctx)
  const running = new Set()
  const track = operation => {
    running.add(operation)
    return operation.finally(() => running.delete(operation))
  }
  ctx.effect(() => async () => {
    generation.release()
    lifetime.abort(new Error('Image bridge was unloaded.'))
    await Promise.allSettled([...running])
  })
  // The provider's own capability. A recorded value that is itself a bridge wrapper is
  // replaced, so a base poisoned by an earlier generation cannot persist in the process.
  const service = ctx.llm
  const unwrap = start => {
    const seen = new Set()
    let current = start
    while (current && current[NATIVE_RESOLVE] && !seen.has(current)) { seen.add(current); current = current[NATIVE_RESOLVE] }
    return current
  }
  const recorded = service[NATIVE_BASE]
  if (!recorded || recorded[NATIVE_RESOLVE]) service[NATIVE_BASE] = unwrap(service.resolveModelInfo)
  const resolveNative = service[NATIVE_BASE].bind(service)
  const nativeLlm = {
    resolveModelInfo: resolveNative,
    prepareCall: (...args) => ctx.llm.prepareCall(...args),
    listProviders: (...args) => ctx.llm.listProviders(...args),
    listModels: (...args) => ctx.llm.listModels(...args),
  }
  // DSH refuses an image prompt unless the routed model declares image input, so a
  // bridged text-only route must report that capability here while dispatch keeps
  // projecting the image to text for the real adapter. The wrapper carries the true
  // resolver so a reloaded generation unwraps it instead of nesting inside it, and a
  // superseded wrapper stops claiming the capability.
  ctx.effect(() => {
    const base = service[NATIVE_BASE]
    if (generation.current()) {
      const wrapped = async function (provider, model, signal) {
        const info = await base.call(this ?? service, provider, model, signal)
        return generation.current() ? bridgedModalities(info, selectedRoute(readConfig(config), { provider, model })) : info
      }
      Object.defineProperty(wrapped, NATIVE_RESOLVE, { value: base })
      service.resolveModelInfo = wrapped
      return () => { if (service.resolveModelInfo === wrapped) service.resolveModelInfo = base }
    }
    return () => {}
  })
  const accessFor = agent => attachment => {
    const attachments = agent.ctx.get('attachments') ?? ctx.get('attachments')
    const fs = agent.ctx.get('fs') ?? ctx.get('fs')
    return attachments && fs ? resolveImageAttachmentAccess(attachments, path => fs.processPathFromHostPath(path), attachment) : undefined
  }
  ctx.on('agent/pre-step', (payload, next) => generation.current() ? track(bridgeStep(nativeLlm, readConfig(config), {
    ...payload, signal: AbortSignal.any([payload.signal, lifetime.signal]),
  }, next, createUserMessage, accessFor(payload.agent))) : next())

  ctx.inject(['fs', 'attachments', 'workingDirectory', 'tools'], scope => {
    const selectionFor = agent => agent?.session.requestHeader()?.config ?? agent?.model.current()
    const active = ({ modelSelection, signal, values = readConfig(config) }) => track((async () => {
      if (!generation.current() || !selectedRoute(values, modelSelection)) return false
      const combined = AbortSignal.any([signal, lifetime.signal])
      return isTextOnly(await abortable(() => resolveNative(modelSelection.provider, modelSelection.model, combined), combined))
    })())
    const inspect = (args, exec) => track((async () => {
      const values = readConfig(config)
      const signal = AbortSignal.any([exec.signal, lifetime.signal])
      const selection = selectionFor(exec.agent)
      if (!exec.agent || !await active({ modelSelection: selection, signal, values })) {
        throw new Error('Image bridge is not enabled for this model. Connect it to a vision model in the blueprint.')
      }
      const vision = visionFor(values, selection)
      if (typeof args.question !== 'string' || !args.question.trim()) throw new Error('Supply a non-empty image question.')
      if (args.question.length > 16000) throw new Error('The image question is too long (maximum 16000 characters).')
      const requested = Array.isArray(args.file_path) ? args.file_path : [args.file_path]
      if (requested.length === 0) throw new Error('Supply at least one image path.')
      if (requested.length > MAX_INSPECTION_IMAGES) throw new Error(`inspect_image accepts at most ${MAX_INSPECTION_IMAGES} images per call.`)
      if (!requested.every(path => typeof path === 'string' && path.trim())) throw new Error('file_path must be a non-empty string or an array of non-empty strings.')
      const fs = exec.agent.ctx.get('fs') ?? scope.fs
      const attachments = exec.agent.ctx.get('attachments') ?? scope.attachments
      const directory = exec.agent.ctx.get('workingDirectory') ?? scope.workingDirectory
      const access = accessFor(exec.agent)
      const loaded = []
      const seen = new Set()
      for (const address of requested) {
        const item = await loadInspectionImage(fs, attachments, directory, { ...exec, arguments: args, signal }, access, address)
        if (item.target) scope.emit('fs/observed', item.target, { kind: 'present', version: item.version }, exec)
        // The same file may arrive twice through different addresses.
        if (seen.has(item.attachment.attachmentId)) continue
        seen.add(item.attachment.attachmentId)
        loaded.push(item)
      }
      signal.throwIfAborted()
      const reply = await askImage(nativeLlm, loaded.map(item => item.attachment), { ...values, vision }, { question: args.question, sessionId: exec.agent.id, signal })
      signal.throwIfAborted()
      return { ...reply, paths: loaded.map(item => item.path) }
    })())
    // 0.3 replaced step-time tool conditions with per-Agent tool registries: the
    // definition is registered once in a registry this plugin includes, and each
    // Agent sees it only while its own route is a bridged text-only model. The
    // check runs for existing Agents at load and again whenever a Session records
    // another model selection or request header, so a bridged route is offered the
    // tool before its next step.
    const inspectionTools = new AgentToolRegistry()
    const offered = agent => generation.current()
      ? track((async () => {
        try {
          return await active({ modelSelection: selectionFor(agent), signal: lifetime.signal })
        } catch {
          // An unreadable capability must not turn into permission to inspect images.
          return false
        }
      })())
      : Promise.resolve(false)
    // One live check per Agent; a newer check discards an older one's answer.
    const checks = new WeakMap()
    const syncAgent = agent => {
      if (!agent) return
      const latest = {}
      checks.set(agent, latest)
      offered(agent).then((visible) => {
        if (!generation.current() || checks.get(agent) !== latest) return
        try {
          inspectionTools.set(agent, visible ? ['inspect_image'] : [])
        } catch {
          // The Agent scope went away while the capability check ran.
        }
      })
    }
    const syncAll = () => {
      for (const agent of ctx.get('agents')?.list?.() ?? []) syncAgent(agent)
    }
    ctx.on('agent/created', payload => syncAgent(payload?.agent ?? payload))
    ctx.on('session/event', (session, event) => {
      if (event?.type !== 'model/selection' && event?.type !== 'request/header' && event?.type !== 'agent-preset/selected') return
      syncAgent(ctx.get('agents')?.get?.(session.id))
    })
    scope.effect(() => generation.hold(inspectionTools.register({
      name: 'inspect_image',
      description: 'Ask the vision assistant connected to this main model in the image bridge blueprint a question about attached images or local image files. Pass one path, or an array of up to 8 paths to inspect them together in a single vision request. Returns its answer as text. You can ask further questions about the same files.',
      parameters: {
        type: 'object', additionalProperties: false,
        properties: {
          file_path: {
            anyOf: [
              { type: 'string', description: 'One image file path or attachment address provided in the conversation.' },
              { type: 'array', minItems: 1, maxItems: MAX_INSPECTION_IMAGES, items: { type: 'string' }, description: 'Several image paths or attachment addresses inspected together in one request.' },
            ],
            description: 'One image path, or up to 8 image paths to inspect together.',
          },
          question: { type: 'string', description: 'The specific visual question or inspection task for the vision assistant (up to 16000 characters).' },
        }, required: ['file_path', 'question'],
      },
      output: {
        schema: {
          type: 'object', additionalProperties: false,
          properties: {
            paths: { type: 'array', items: { type: 'string' } }, question: { type: 'string' }, answer: { type: 'string' },
            request: { type: 'object', additionalProperties: true }, usage: { type: 'object', additionalProperties: true },
          }, required: ['paths', 'question', 'answer', 'request'],
        },
        render: (_args, value) => inspectionContent(value),
        presentationMeta: (_args, value) => ({ paths: value.paths, imageBridge: { request: value.request, ...value.usage ? { usage: value.usage } : {} } }),
      },
      timeoutMs: 310000,
      isConcurrencySafe: () => true,
      execute: inspect,
      presentCall: args => ({
        card: 'generic', title: 'Inspect image', kind: 'read',
        locations: (Array.isArray(args.file_path) ? args.file_path : [args.file_path]).map(path => ({ path })),
      }),
    })))
    scope.effect(() => generation.hold(scope.tools.include(inspectionTools)))
    syncAll()

    // Keep the native tool's contract for a bridged text-only route: the bridge owns
    // image inspection, so a recognized image path is refused before the native reader
    // runs. Attachment stores serve extensionless object paths, so an ambiguous path is
    // read and a result that carries image bytes is replaced by the same guidance;
    // a native refusal still surfaces, which keeps the format error for a non-image.
    scope.on('tools/execute', (exec, next) => {
      if (!generation.current() || exec.name !== 'read_image' || !exec.agent) return next()
      const values = readConfig(config)
      const selection = selectionFor(exec.agent)
      if (!selectedRoute(values, selection)) return next()
      return track((async () => {
        const signal = AbortSignal.any([exec.signal, lifetime.signal])
        // A bridged route is text-only by contract here, so an unreadable capability
        // must not turn into permission to hand the model image bytes.
        const info = await abortable(() => resolveNative(selection.provider, selection.model, signal), signal)
          .catch(error => { if (signal.aborted) throw error; return undefined })
        const textOnly = info === undefined || isTextOnly(info)
        const guidance = () => {
          const message = `This model cannot inspect an image through read_image. Call inspect_image with file_path ${JSON.stringify(exec.arguments.file_path)} and a question describing what you want the configured vision assistant to inspect. file_path also accepts an array of paths to inspect several images together.`
          return { isError: true, error: { message, info: { name: 'Error', code: 'IMAGE_UNSUPPORTED_MODEL' } }, content: [{ type: 'text', text: message }] }
        }
        if (!textOnly) return await abortable(next, signal)
        if (isImagePath(exec.arguments?.file_path)) return guidance()
        const result = await abortable(next, signal)
        if (result.isError) return result
        return Array.isArray(result.content) && result.content.some(block => block?.type === 'image') ? guidance() : result
      })())
    })
  })

  ctx.inject(['connection'], scope => {
    scope.effect(() => scope.connection.fetch.register({
      path: CATALOG_PATH, methods: ['GET'], requestBody: 'buffered',
      fetch: request => track((async () => {
        const signal = AbortSignal.any([request.signal, lifetime.signal, AbortSignal.timeout(30000)])
        try {
          return Response.json(await modelCatalog(nativeLlm, signal), { headers: { 'Cache-Control': 'no-store' } })
        } catch {
          return Response.json({ error: 'The model catalog could not be loaded. Refresh and try again.' }, { status: 503 })
        }
      })()),
    }))
  })

  ctx.inject(['settings', 'tools'], scope => {
    const routeSchema = { type: 'object', properties: { provider: { type: 'string', minLength: 1 }, model: { type: 'string', minLength: 1 } }, required: ['provider', 'model'], additionalProperties: false }
    const fields = {
      enabled: { type: 'boolean' },
      connections: {
        type: 'array', description: 'One vision bridge per main model. Multiple main models may share a vision model. An empty array disconnects all models.',
        items: { type: 'object', properties: { target: routeSchema, vision: routeSchema }, required: ['target', 'vision'], additionalProperties: false },
      },
      visionTokenLimits: {
        type: 'array', description: 'Optional exact-model output token overrides. Unlisted vision models use their provider default, or 4096 when unavailable.',
        items: { type: 'object', properties: { vision: routeSchema, maxTokens: { type: 'integer', minimum: 1, maximum: 1000000 } }, required: ['vision', 'maxTokens'], additionalProperties: false },
      },
      timeoutMs: { type: 'integer', minimum: 1000, maximum: 300000, description: '1000 to 300000 milliseconds; default 120000.' },
    }
    scope.effect(() => scope.tools.register({
      name: 'image_bridge_config', deferLoading: true,
      description: 'List eligible text-only and vision models, inspect image bridge settings, or save its configuration. The selected vision provider receives each inspected image and question and may charge per tool call.',
      parameters: {
        type: 'object', additionalProperties: false,
        properties: {
          action: { type: 'string', enum: ['catalog', 'get', 'configure'] },
          settings: { type: 'object', properties: fields, additionalProperties: false, description: 'Fields to change for configure. Omitted fields keep their current values.' },
          expectedRevision: { type: 'integer', description: 'Revision from get; required for configure to prevent overwriting another editor.' },
        }, required: ['action'],
      },
      output: {
        schema: { type: 'object', additionalProperties: true },
        render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
      },
      async execute(args, exec) {
        const signal = AbortSignal.any([exec.signal, lifetime.signal, AbortSignal.timeout(30000)])
        if (args.action === 'catalog') return await modelCatalog(nativeLlm, signal)
        const descriptor = () => scope.settings.describe().find(item => item.ns === 'image-bridge')
        if (args.action === 'configure') {
          if (!args.settings || Object.keys(args.settings).length === 0) throw new Error('Supply at least one configuration field.')
          if (!Number.isSafeInteger(args.expectedRevision)) throw new Error('Read get first and supply expectedRevision.')
          if (args.settings.visionTokenLimits !== undefined) {
            const seenVision = new Set()
            for (const item of args.settings.visionTokenLimits) {
              if (!validRoute(item.vision) || !Number.isSafeInteger(item.maxTokens) || item.maxTokens < 1 || item.maxTokens > 1000000) {
                throw new Error('Each vision model token limit must have a valid route and an integer from 1 to 1000000.')
              }
              const key = routeKey(item.vision)
              if (seenVision.has(key)) throw new Error('Each vision model can have only one output token limit.')
              seenVision.add(key)
            }
          }
          if (args.settings.connections !== undefined) {
            const connections = args.settings.connections
            const targets = new Set()
            for (const connection of connections) {
              if (!connection.target.provider.trim() || !connection.target.model.trim()
                || !connection.vision.provider.trim() || !connection.vision.model.trim()) {
                throw new Error('Both ends of a connection need a provider and model.')
              }
              const key = routeKey(connection.target)
              if (targets.has(key)) throw new Error('Each main model can have only one vision bridge. Replace its connection instead of adding a second one.')
              targets.add(key)
            }
            const catalog = await modelCatalog(nativeLlm, signal)
            if (connections.some(connection => !catalog.targets.some(candidate => routeKey(candidate) === routeKey(connection.target)))) {
              throw new Error('Connection targets must be currently available models with text-only input.')
            }
            if (connections.some(connection => !catalog.vision.some(candidate => routeKey(candidate) === routeKey(connection.vision)))) {
              throw new Error('Each connected vision model must accept image input.')
            }
          }
          signal.throwIfAborted()
          const ops = Object.entries(args.settings).map(([field, value]) => ({ op: 'set', path: [field], value }))
          if (args.settings.connections !== undefined || args.settings.visionTokenLimits !== undefined) {
            if (args.settings.visionTokenLimits === undefined) ops.push(
              { op: 'set', path: ['visionTokenLimits'], value: readConfig(config).visionTokenLimits },
            )
            ops.push({ op: 'set', path: ['maxTokens'], value: null })
          }
          if (args.settings.connections !== undefined) ops.push(
            { op: 'set', path: ['targets'], value: [] },
            { op: 'set', path: ['vision'], value: null },
          )
          await scope.settings.mutate('image-bridge', ops, args.expectedRevision)
        } else if (args.action !== 'get') throw new Error('Unknown image bridge action.')
        const current = descriptor()
        if (!current) throw new Error('Image bridge configuration is unavailable in this profile.')
        return { settings: readConfig(config), revision: current.revision }
      },
    }))
  })
}
