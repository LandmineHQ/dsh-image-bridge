/**
 * Per-Agent tool admission against the installed DSH runtime (0.3 and later).
 *
 * 0.3 replaced `ctx.tools.register(tool, { when })` with registries whose
 * providers add tools to individual Agents. This drives the plugin's own
 * admission path — the blueprint decides which route is bridged, and the Agent
 * tool registry follows any recorded model selection — without a Session
 * log, network access, or paid model requests.
 *
 * Run with DSH_NODE_EXECUTABLE (ELECTRON_RUN_AS_NODE=1 for Desktop) from a DSH
 * session, so DSH_INSTALL_DIR names the installation under test.
 */
const { registerHooks } = require('node:module')
const { pathToFileURL } = require('node:url')
const path = require('node:path')
const assert = require('node:assert/strict')

if (!process.env.DSH_INSTALL_DIR) throw new Error('Run from a DSH session with DSH_INSTALL_DIR set.')
const anchor = pathToFileURL(path.join(process.env.DSH_INSTALL_DIR, 'package.json')).href
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context)
    } catch (error) {
      if (!specifier.startsWith('@deepseek-ai/')) throw error
      return next(specifier, { ...context, parentURL: anchor })
    }
  },
})

/** Wait until a predicate holds, or fail the harness. */
async function settle(predicate, description) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (predicate()) return
    await new Promise(resolve => setTimeout(resolve, 5))
  }
  assert.fail(`timed out waiting for ${description}`)
}

;(async () => {
  const { Context } = await import('@deepseek-ai/cordis')
  const { LlmRuntime, LlmAdapter } = await import('@deepseek-ai/dsh-llm')
  const { ToolsService } = await import('@deepseek-ai/dsh-tools')
  const { NativeToolRegistry } = await import('@deepseek-ai/dsh-tools/pipeline')
  const { createScope } = await import('@deepseek-ai/dsh-scope')
  const plugin = await import(pathToFileURL(path.resolve(__dirname, '..', 'index.js')).href)

  /** A provider whose `text` route is text-only and whose `native` route reads images itself. */
  class FixtureAdapter extends LlmAdapter {
    async resolveModel(provider, model) {
      return {
        provider, id: model, name: model,
        inputModalities: model === 'text' ? ['text'] : ['text', 'image'],
      }
    }
    // eslint-disable-next-line require-yield
    async *stream() { throw new Error('the registry harness must not call a model') }
  }

  const ctx = new Context()
  const selection = { provider: 'fixture', model: 'text' }
  const agents = []
  ctx.provide('systemPrompt', { tools: () => () => {}, section: () => () => {}, getSectionOrder: () => 0 })
  ctx.provide('fs', {})
  ctx.provide('attachments', {})
  ctx.provide('workingDirectory', {})
  ctx.provide('agents', { list: () => agents, get: id => agents.find(agent => agent.id === id) })
  await ctx.plugin(LlmRuntime)
  ctx.llm.registerAdapter(['fixture'], new FixtureAdapter())
  ctx.llm.listProviders = () => [{ id: 'fixture', name: 'Fixture' }]
  ctx.llm.listModels = async () => [
    { id: 'text', name: 'Text', inputModalities: ['text'] },
    { id: 'native', name: 'Native', inputModalities: ['text', 'image'] },
    { id: 'vision', name: 'Vision', inputModalities: ['text', 'image'] },
  ]
  await ctx.plugin(ToolsService)
  ctx.tools.setRoot(new NativeToolRegistry())
  await ctx.plugin(plugin, {
    enabled: true,
    connections: [{ target: { provider: 'fixture', model: 'text' }, vision: { provider: 'fixture', model: 'vision' } }],
  })
  const agent = {
    id: 'registry-agent',
    session: { requestHeader: () => ({ config: selection }) },
    model: { current: () => selection },
  }
  agent.ctx = createScope(ctx, agent).ctx
  agents.push(agent)
  const offered = () => ctx.tools.getAll(agent).some(tool => tool.name === 'inspect_image')

  ctx.emit('agent/created', { agent })
  await settle(offered, 'inspect_image on a bridged text-only route')
  assert.equal(offered(), true, 'a bridged text-only route receives the inspection tool')

  selection.model = 'native'
  ctx.emit('session/event', { id: agent.id }, { type: 'model/selection' })
  await settle(() => !offered(), 'inspect_image to leave a native route')
  assert.equal(offered(), false, 'a route that reads images natively is not bridged')

  selection.model = 'text'
  ctx.emit('session/event', { id: agent.id }, { type: 'request/header' })
  await settle(offered, 'inspect_image to return with the bridged route')
  assert.equal(offered(), true, 'the tool returns with the recorded route')

  const other = { id: 'unmapped-agent', session: { requestHeader: () => ({ config: { provider: 'fixture', model: 'other' } }) }, model: { current: () => ({ provider: 'fixture', model: 'other' }) } }
  other.ctx = createScope(ctx, other).ctx
  agents.push(other)
  ctx.emit('agent/created', { agent: other })
  await new Promise(resolve => setTimeout(resolve, 30))
  assert.equal(ctx.tools.getAll(other).some(tool => tool.name === 'inspect_image'), false, 'an unconnected route receives nothing')

  const unscoped = ctx.tools.getAll()
  assert.equal(unscoped.some(tool => tool.name === 'inspect_image'), true, 'the catalog still lists the tool')

  console.log('PASS inspect_image follows the bridged route of each Agent')
  console.log('PASS a native route and an unconnected route never see it')
  console.log('ALL PASS')
  process.exit(0)
})().catch((error) => {
  console.error(error)
  process.exit(1)
})
