window.__ModuleLoader__.load({
  id: '@local/dsh-image-bridge',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'settings.imageBridge'

    const en = {
      summary: 'Let selected text-only models ask a configured vision model questions about images through inspect_image.',
      unavailable: 'Configuration is unavailable on this page. Open Plugins → this bundle → the image bridge row → Configure, and check that the row is loaded.',
      loadingSettings: 'Loading the current configuration…',
      readOnly: 'This configuration is read-only.',
      enabled: 'Enable image bridge',
      enabledHint: 'Only explicit inspect_image tool calls send an image to the configured vision model.',
      toolHint: 'The model can call inspect_image with file_path and question to ask a focused question. read_image is handled by DSH natively; if an older read_image call is unsupported for the target model, use inspect_image instead. Results stay in tool history.',
      notice: 'Each explicit inspect_image call sends only its requested image and question to the vision provider; charges may apply.',
      directory: 'Model directory',
      search: 'Search providers and models',
      refresh: 'Refresh',
      retry: 'Retry',
      clearSearch: 'Clear search',
      loadingCatalog: 'Loading the model directory…',
      catalogFailed: 'The model directory could not be loaded. Your configuration and draft have been kept.',
      catalogHttp: 'The directory request returned HTTP {status}.',
      catalogInvalid: 'The directory response has an unexpected format.',
      catalogNetwork: 'Check the connection and retry.',
      partialFailures: 'Some providers could not be queried. Their missing models are unverified, and saved selections are kept.',
      vision: 'Vision model',
      visionHint: 'Choose an image-capable model to answer inspect_image questions for the target models.',
      noVision: 'No vision model selected',
      noVisionModels: 'No image-capable models are available. Add or enable one in your provider settings, then refresh.',
      targets: 'Text-only target models',
      targetsHint: 'Only models known to accept text without native image input appear here.',
      selectedCount: '{count} target models connected',
      noTargets: 'No eligible text-only models are available. Native image-capable models are excluded.',
      noMatches: 'No models match your search.',
      missingTargets: 'Targets outside the current directory',
      missingHint: 'Saved connections are kept until you explicitly disconnect and save them.',
      missingVision: 'The saved vision model is outside the current directory.',
      modelUnavailable: 'Unavailable or no longer eligible',
      modelUnverified: 'Availability could not be verified',
      remove: 'Remove',
      removeModel: 'Remove {model}',
      visionNeeded: 'Connect every enabled target to a vision model before saving.',
      duplicateTarget: 'This target has multiple saved routes. Reconnect it or disconnect its routes before saving.',
      blueprintInstructions: 'Drag a port from a left text-only model to a right vision model, or click the two ports. Save to apply.',
      blueprintKeyboardHint: 'Keyboard: press Enter or Space on one port, then the opposite port. Escape cancels.',
      blueprintEmpty: 'No connections yet. Connect a left-side model to a right-side vision model; Save to apply.',
      targetColumnHint: 'Text-only models',
      visionColumnHint: 'Image-capable models',
      targetPort: 'Connect text-only model {model} to a vision model',
      visionPort: 'Connect a target to vision model {model}',
      targetPortTitle: 'Drag right, or select this port first',
      visionPortTitle: 'Drop here, or select after a target port',
      configureModelTokens: 'Configure output tokens',
      tokenButtonLabel: 'Configure output tokens for {model}',
      tokenSummary: 'Output limit: {count} ({source})',
      tokenProviderDefault: 'Provider default',
      tokenFallback: 'fallback',
      tokenCustom: 'custom',
      tokenScope: 'Applies to every main model connected to this vision model.',
      tokenProviderHint: 'Provider output limit: {count}. Choose provider default to follow future provider changes.',
      tokenFallbackHint: 'No provider output limit is available; the default is 4096.',
      tokenUnknownHint: 'The provider limit could not be verified; 4096 is used until you refresh the directory.',
      tokenInput: 'Maximum output tokens',
      invalidTokenInput: 'Enter a whole number from 1 to 1,000,000.',
      applyTokens: 'Apply',
      useProviderDefault: 'Use provider default',
      closeTokenEditor: 'Close settings',
      connectionUnavailable: 'Saved model is missing or unverified. Disconnect explicitly to remove this route.',
      connectionPending: '{side} port selected. Choose an opposite-side port, or press Escape.',
      connections: 'Connections',
      disconnect: 'Disconnect {model}',
      disconnectButton: 'Disconnect',
      advanced: 'Advanced settings',
      timeout: 'Vision request timeout (ms)',
      timeoutHint: 'Time allowed for each inspect_image request: 1,000–300,000 milliseconds.',
      invalidTimeout: 'Enter a whole number from 1,000 to 300,000 for the timeout.',
      save: 'Save',
      saving: 'Saving…',
      awaitingSave: 'Changes were accepted. Waiting for the updated configuration…',
      saved: 'Configuration saved.',
      unsaved: 'Unsaved changes',
      saveHint: 'Selections and other changes are persisted only when you click Save.',
      saveFailed: 'The configuration was not accepted. Your draft is kept; review the values and retry.',
      conflict: 'The saved configuration changed while you were editing. Your draft is kept. Reload the saved values, or keep your draft against the current revision, review it, and save again.',
      reloadSaved: 'Reload saved values',
      keepDraft: 'Keep my draft',
      discard: 'Discard changes',
    }
    const zh = {
      summary: '让所选纯文本模型通过 inspect_image 向配置的视觉模型提问图片内容。',
      unavailable: '此页面暂时无法配置。请打开「插件」→ 本插件包 →「图片理解桥接」插件行 →「配置」，并确认该行已加载。',
      loadingSettings: '正在读取当前配置…',
      readOnly: '此配置为只读。',
      enabled: '启用图片理解桥接',
      enabledHint: '只有主模型显式调用 inspect_image 时，才会向所连视觉模型发送图片。',
      toolHint: '主模型可以传入 file_path 和 question 调用 inspect_image 提出具体问题。read_image 由 DSH 原生处理；旧的 read_image 调用若不支持当前目标模型，请改用 inspect_image。结果保留在工具历史中。',
      notice: '每次显式 inspect_image 调用只会发送被请求的图片和问题，可能产生费用。',
      directory: '模型目录',
      search: '搜索服务商或模型',
      refresh: '刷新',
      retry: '重试',
      clearSearch: '清除搜索',
      loadingCatalog: '正在读取模型目录…',
      catalogFailed: '模型目录读取失败，已保留当前配置和草稿。',
      catalogHttp: '模型目录请求返回 HTTP {status}。',
      catalogInvalid: '模型目录响应格式不符合预期。',
      catalogNetwork: '请检查连接后重试。',
      partialFailures: '部分服务商的模型目录读取失败，无法确认其中缺失模型是否可用，已保留原有选择。',
      vision: '视觉模型',
      visionHint: '单选一个支持图片输入的模型，回答目标模型通过 inspect_image 提出的图片问题。',
      noVision: '暂不选择视觉模型',
      noVisionModels: '暂无可用的视觉模型。请先在服务商设置中添加或启用支持图片的模型，然后刷新。',
      targets: '主模型',
      targetsHint: '这里只列出已确认不支持原生图片输入的纯文本模型。同一服务商同时有视觉与纯文本模型时，只列出其中的纯文本模型；目标模型收到的是工具返回结果，不是自动转录。',
      selectedCount: '已选 {count} 个目标模型',
      noTargets: '暂无符合条件的纯文本模型。原生支持图片输入的模型不会列在目标中。',
      noMatches: '没有符合搜索条件的模型。',
      missingTargets: '当前目录之外的已选模型',
      missingHint: '这些选择会保留，只有明确移除并保存后才会删除。',
      missingVision: '所选视觉模型不在当前目录中。',
      modelUnavailable: '不可用或已不符合条件',
      modelUnverified: '暂时无法确认是否可用',
      remove: '移除',
      removeModel: '移除 {model}',
      visionNeeded: '启用桥接时，请先为每个目标模型连接视觉模型再保存。',
      duplicateTarget: '此目标存在多条已保存连线。请重新连接或断开其连线后再保存。',
      blueprintInstructions: '从左侧主模型端口拖到右侧视觉模型，或依次点击两端端口。保存后生效。',
      blueprintKeyboardHint: '键盘操作：用 Enter/空格选择一侧端口，再选另一侧；按 Escape 取消。',
      blueprintEmpty: '尚无连线。从左侧模型端口拖到右侧视觉模型，保存后生效。',
      targetColumnHint: '纯文本模型',
      visionColumnHint: '支持图片的模型',
      targetPort: '将纯文本模型 {model} 连接到视觉模型',
      visionPort: '将目标模型连接到视觉模型 {model}',
      targetPortTitle: '拖到右侧端口，或先选中此端口',
      visionPortTitle: '拖放到此处，或在选中目标端口后选择',
      configureModelTokens: '配置输出 token',
      tokenButtonLabel: '配置 {model} 的输出 token 上限',
      tokenSummary: '输出上限：{count}（{source}）',
      tokenProviderDefault: 'Provider 默认值',
      tokenFallback: '回退值',
      tokenCustom: '自定义',
      tokenScope: '此设置适用于连接到该视觉模型的所有主模型。',
      tokenProviderHint: 'Provider 输出上限：{count}。选择“Provider 默认值”可跟随其后续调整。',
      tokenFallbackHint: 'Provider 未提供输出上限，默认使用 4096。',
      tokenUnknownHint: '暂时无法确认 Provider 上限；刷新模型目录前使用 4096。',
      tokenInput: '最大输出 token 数',
      invalidTokenInput: '请输入 1 到 1,000,000 之间的整数。',
      applyTokens: '应用',
      useProviderDefault: '使用 Provider 默认值',
      closeTokenEditor: '收起设置',
      connectionUnavailable: '已保存模型缺失或未验证；请明确断开后才会移除此连线。',
      connectionPending: '已选中{side}端口。请选择另一侧端口，或按 Escape 取消。',
      connections: '当前连线',
      disconnect: '断开目标 {model} 的连线',
      disconnectButton: '断开',
      advanced: '高级设置',
      timeout: '视觉请求超时（毫秒）',
      timeoutHint: '每次 inspect_image 请求的等待时限：1,000–300,000 毫秒。',
      invalidTimeout: '请将超时填写为 1,000 至 300,000 之间的整数。',
      save: '保存',
      saving: '保存中…',
      awaitingSave: '更改已被接受，正在等待读取更新后的配置…',
      saved: '配置已保存。',
      unsaved: '有未保存的更改',
      saveHint: '选择模型和修改参数后，只有点击「保存」才会持久化。',
      saveFailed: '配置未被接受，已保留草稿，请检查参数后重试。',
      conflict: '编辑期间已保存的配置发生了变化，草稿已保留。可以重新载入已保存的值，或保留草稿并基于当前版本检查后再次保存。',
      reloadSaved: '载入已保存的值',
      keepDraft: '保留我的草稿',
      discard: '放弃更改',
    }

    const color = {
      primary: 'var(--dsw-alias-label-primary)',
      secondary: 'var(--dsw-alias-label-secondary)',
      border: 'var(--dsw-alias-border-l1)',
      error: 'var(--dsw-alias-state-error-primary)',
      success: 'var(--dsw-alias-state-success-primary)',
      warn: 'var(--dsw-alias-state-warn-primary)',
    }
    const hintStyle = { margin: '4px 0 0', fontSize: '12px', lineHeight: 1.6, color: color.secondary, overflowWrap: 'anywhere' }
    const titleStyle = { margin: 0, padding: 0, fontSize: '13px', lineHeight: 1.6, fontWeight: 600, color: color.primary }
    const fieldsetStyle = { margin: 0, padding: 0, minWidth: 0, border: 0 }
    const actionsStyle = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }
    const boxStyle = { padding: '10px 12px', border: `1px solid ${color.border}`, borderRadius: '8px', background: 'var(--dsw-alias-bg-layer-1)', minWidth: 0 }
    const choiceStyle = { display: 'flex', alignItems: 'flex-start', gap: '8px', padding: '7px 8px', fontSize: '13px', lineHeight: 1.5, overflowWrap: 'anywhere' }
    const checkStyle = { margin: '3px 0 0', flexShrink: 0, accentColor: 'var(--dsw-alias-brand-primary)' }
    const listStyle = { marginTop: '8px', maxHeight: '300px', overflowY: 'auto', border: `1px solid ${color.border}`, borderRadius: '6px', background: 'var(--dsw-alias-bg-layer-2)' }
    const inputStyle = (disabled) => ({
      boxSizing: 'border-box', width: '100%', minWidth: 0, padding: '7px 9px', border: `1px solid ${color.border}`,
      borderRadius: '6px', background: disabled ? 'var(--dsw-alias-bg-layer-1)' : 'var(--dsw-alias-bg-layer-2)',
      color: disabled ? color.secondary : color.primary, fontSize: '13px', fontFamily: 'inherit', lineHeight: 1.5,
    })
    const buttonStyle = (primary, disabled) => ({
      padding: '6px 12px', borderRadius: '6px', fontSize: '13px', lineHeight: 1.5, fontFamily: 'inherit',
      border: primary ? '1px solid var(--dsw-alias-brand-primary)' : '1px solid var(--dsw-alias-border-l2)',
      background: primary ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-bg-layer-2)',
      color: primary ? 'var(--dsw-alias-bg-base)' : color.primary, cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.5 : 1,
    })

    function format(t, key, values) {
      return t(key).replace(/\{(\w+)\}/g, (match, name) => Object.hasOwn(values, name) ? String(values[name]) : match)
    }
    function isRef(value) {
      return value !== null && typeof value === 'object' && typeof value.provider === 'string' && value.provider.trim() !== '' && typeof value.model === 'string' && value.model.trim() !== ''
    }
    function refOf(value) {
      return { provider: value.provider, model: value.model }
    }
    function refKey(value) {
      return JSON.stringify([value.provider, value.model])
    }
    function sameRef(a, b) {
      return a === null || b === null ? a === b : a.provider === b.provider && a.model === b.model
    }
    function uniqueRefs(values) {
      const entries = new Map()
      for (const value of values) if (isRef(value)) entries.set(refKey(value), refOf(value))
      return [...entries.values()].sort((a, b) => refKey(a) < refKey(b) ? -1 : refKey(a) > refKey(b) ? 1 : 0)
    }
    function configOf(value) {
      const config = value !== null && typeof value === 'object' ? value : {}
      const connections = Array.isArray(config.connections)
        ? config.connections.filter(value => value && isRef(value.target) && isRef(value.vision)).map(value => ({ target: refOf(value.target), vision: refOf(value.vision) }))
        : isRef(config.vision)
          ? uniqueRefs(Array.isArray(config.targets) ? config.targets : []).map(target => ({ target, vision: refOf(config.vision) }))
          : []
      const visionTokenLimits = Array.isArray(config.visionTokenLimits)
        ? config.visionTokenLimits.filter(item => item && isRef(item.vision) && Number.isSafeInteger(item.maxTokens) && item.maxTokens > 0)
          .map(item => ({ vision: refOf(item.vision), maxTokens: item.maxTokens }))
        : Number.isSafeInteger(config.maxTokens) && config.maxTokens >= 256
          ? uniqueRefs(connections.map(item => item.vision)).map(vision => ({ vision, maxTokens: config.maxTokens }))
          : []
      return {
        enabled: typeof config.enabled === 'boolean' ? config.enabled : true,
        connections,
        visionTokenLimits,
        timeoutMs: Number.isInteger(config.timeoutMs) ? config.timeoutMs : 120000,
      }
    }
    function draftOf(config) {
      return { ...config, visionTokenLimits: config.visionTokenLimits.map(item => ({ vision: refOf(item.vision), maxTokens: String(item.maxTokens) })), timeoutMs: String(config.timeoutMs) }
    }
    function editorOf(config, revision) {
      return { base: config, revision, draft: draftOf(config) }
    }
    function isDirty(editor) {
      return JSON.stringify(editor.draft) !== JSON.stringify(draftOf(editor.base))
    }
    function validInteger(value, min, max) {
      return /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) >= min && Number(value) <= max
    }
    function readCatalog(payload) {
      if (payload === null || typeof payload !== 'object' || !Array.isArray(payload.targets) || !Array.isArray(payload.vision) || !Array.isArray(payload.failures)) throw new Error('catalog-format')
      const models = (rows) => {
        const result = new Map()
        for (const row of rows) {
          if (!isRef(row)) throw new Error('catalog-format')
          result.set(refKey(row), {
            ...refOf(row), providerName: typeof row.providerName === 'string' && row.providerName !== '' ? row.providerName : row.provider,
            name: typeof row.name === 'string' && row.name !== '' ? row.name : row.model,
            defaultMaxTokensKnown: row.defaultMaxTokensKnown === true,
            ...Number.isSafeInteger(row.defaultMaxTokens) && row.defaultMaxTokens > 0 ? { defaultMaxTokens: row.defaultMaxTokens } : {},
          })
        }
        return [...result.values()]
      }
      const failures = payload.failures.map((failure) => {
        if (failure === null || typeof failure !== 'object' || typeof failure.provider !== 'string' || typeof failure.message !== 'string') throw new Error('catalog-format')
        return { provider: failure.provider, message: failure.message }
      })
      return { targets: models(payload.targets), vision: models(payload.vision), failures }
    }

    // A page has at most one request. Changing the generation cancels its predecessor;
    // leaving the page, losing the form, or unloading the plugin cancels it as well.
    function useCatalog(active) {
      const [generation, setGeneration] = React.useState(0)
      const [catalog, setCatalog] = React.useState({ status: 'idle', data: null, error: null })
      React.useEffect(() => {
        if (!active) return undefined
        const controller = new AbortController()
        let current = true
        setCatalog((previous) => ({ ...previous, status: 'loading', error: null }))
        const load = async () => {
          try {
            const response = await fetch(new URL('api/dsh-image-bridge/catalog', document.baseURI), { method: 'GET', credentials: 'same-origin', headers: { accept: 'application/json' }, signal: controller.signal })
            if (!response.ok) {
              if (current) setCatalog((previous) => ({ ...previous, status: 'error', error: { kind: 'http', status: response.status } }))
              return
            }
            let data
            try {
              data = readCatalog(await response.json())
            } catch {
              if (current) setCatalog((previous) => ({ ...previous, status: 'error', error: { kind: 'format' } }))
              return
            }
            if (current) setCatalog({ status: 'ready', data, error: null })
          } catch {
            if (current && !controller.signal.aborted) setCatalog((previous) => ({ ...previous, status: 'error', error: { kind: 'network' } }))
          }
        }
        void load()
        return () => { current = false; controller.abort() }
      }, [active, generation])
      return { ...catalog, refresh: () => setGeneration((value) => value + 1) }
    }

    function matches(model, search) {
      return [model.provider, model.providerName, model.model, model.name].some((text) => text.toLocaleLowerCase().includes(search))
    }
    function groupsOf(models) {
      const groups = new Map()
      for (const model of models) {
        if (!groups.has(model.provider)) groups.set(model.provider, { provider: model.provider, name: model.providerName, models: [] })
        groups.get(model.provider).models.push(model)
      }
      return [...groups.values()]
    }
    function ModelText({ model }) {
      return h('span', { style: { minWidth: 0 } },
        h('span', null, model.name),
        model.name !== model.model ? h('span', { style: { ...hintStyle, display: 'block', margin: 0 } }, model.model) : null,
      )
    }
    function Blueprint({ data, draft, disabled, connectDisabled, query, change, tokenSetting, setTokenSetting, t }) {
      const stageRef = React.useRef(null)
      const scrollRef = React.useRef(null)
      const portRefs = React.useRef(new Map())
      const dragRef = React.useRef(null)
      const clickSuppressRef = React.useRef(null)
      const [geometry, setGeometry] = React.useState({ targets: {}, vision: {} })
      const [drag, setDrag] = React.useState(null)
      const [pending, setPending] = React.useState(null)
      const targetMap = new Map(data.targets.map(model => [refKey(model), model]))
      const visionMap = new Map(data.vision.map(model => [refKey(model), model]))
      for (const connection of draft.connections) {
        if (!targetMap.has(refKey(connection.target))) targetMap.set(refKey(connection.target), { ...connection.target, name: connection.target.model, providerName: connection.target.provider, missing: true })
        if (!visionMap.has(refKey(connection.vision))) visionMap.set(refKey(connection.vision), { ...connection.vision, name: connection.vision.model, providerName: connection.vision.provider, missing: true })
      }
      for (const setting of draft.visionTokenLimits) {
        if (!visionMap.has(refKey(setting.vision))) visionMap.set(refKey(setting.vision), { ...setting.vision, name: setting.vision.model, providerName: setting.vision.provider, missing: true })
      }
      const connectionCounts = new Map()
      for (const connection of draft.connections) connectionCounts.set(refKey(connection.target), (connectionCounts.get(refKey(connection.target)) ?? 0) + 1)
      for (const [key, count] of connectionCounts) if (count > 1 && targetMap.has(key)) targetMap.set(key, { ...targetMap.get(key), duplicate: true })
      const targets = [...targetMap.values()].filter(model => model.missing || model.duplicate || draft.connections.some(connection => sameRef(connection.target, model)) || matches(model, query))
      const visions = [...visionMap.values()].filter(model => model.missing || draft.connections.some(connection => sameRef(connection.vision, model)) || draft.visionTokenLimits.some(item => sameRef(item.vision, model)) || matches(model, query))
      const grouped = models => groupsOf(models)
      const targetRefs = React.useCallback((key, element) => {
        const id = `target:${key}`
        if (element) portRefs.current.set(id, element)
        else portRefs.current.delete(id)
      }, [])
      const visionRefs = React.useCallback((key, element) => {
        const id = `vision:${key}`
        if (element) portRefs.current.set(id, element)
        else portRefs.current.delete(id)
      }, [])
      const measure = React.useCallback(() => {
        const root = stageRef.current
        if (!root) return
        const bounds = root.getBoundingClientRect()
        const measured = { targets: {}, vision: {} }
        for (const [id, element] of portRefs.current) {
          if (!element?.isConnected) continue
          const rect = element.getBoundingClientRect()
          const point = { x: rect.left - bounds.left + rect.width / 2, y: rect.top - bounds.top + rect.height / 2 }
          const separator = id.indexOf(':')
          const side = id.slice(0, separator)
          const key = id.slice(separator + 1)
          measured[side === 'target' ? 'targets' : 'vision'][key] = point
        }
        setGeometry(measured)
      }, [])
      React.useLayoutEffect(() => {
        const stage = stageRef.current
        const scroll = scrollRef.current
        if (!stage || !scroll) return undefined
        let frame = 0
        const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure) }
        const observer = new ResizeObserver(schedule)
        observer.observe(stage)
        observer.observe(scroll)
        for (const element of stage.querySelectorAll('[data-image-bridge-node]')) observer.observe(element)
        schedule()
        scroll.addEventListener('scroll', schedule, true)
        window.addEventListener('resize', schedule)
        return () => { cancelAnimationFrame(frame); observer.disconnect(); scroll.removeEventListener('scroll', schedule, true); window.removeEventListener('resize', schedule) }
      }, [measure, targets.map(refKey).join('|'), visions.map(refKey).join('|')])
      const tokenButtonRefs = React.useRef(new Map())
      const lastClosedToken = React.useRef(null)
      React.useEffect(() => {
        if (!tokenSetting && lastClosedToken.current) {
          tokenButtonRefs.current.get(lastClosedToken.current)?.focus()
          lastClosedToken.current = null
        }
      }, [tokenSetting])
      const closeTokenSetting = key => { lastClosedToken.current = key; setTokenSetting(null) }
      const connect = React.useCallback((target, vision) => {
        if (!target || !vision || disabled || connectDisabled || target.missing || vision.missing) return
        if (!data.targets.some(model => sameRef(model, target)) || !data.vision.some(model => sameRef(model, vision))) return
        change(current => {
          const next = current.connections.filter(item => !sameRef(item.target, target))
          next.push({ target: refOf(target), vision: refOf(vision) })
          next.sort((a, b) => refKey(a.target).localeCompare(refKey(b.target)))
          return { ...current, connections: next }
        })
        setPending(null)
      }, [disabled, connectDisabled, data, change])
      const endpoint = (side, model) => ({ side, model })
      const resolveDrop = (side, model, clientX, clientY) => {
        const element = document.elementFromPoint(clientX, clientY)?.closest('[data-blueprint-port]')
        if (!element || !stageRef.current?.contains(element) || element.dataset.blueprintPort === side) return
        const otherSide = element.dataset.blueprintPort
        const otherModel = (otherSide === 'target' ? targetMap : visionMap).get(element.dataset.modelKey)
        if (!otherModel) return
        if (side === 'target') connect(model, otherModel)
        else connect(otherModel, model)
      }
      React.useEffect(() => {
        if (!drag) return undefined
        const move = event => {
          if (event.pointerId !== drag.pointerId) return
          const current = dragRef.current
          if (!current) return
          const moved = current.moved || Math.hypot(event.clientX - current.startX, event.clientY - current.startY) > 5
          if (moved && !current.moved) setPending(null)
          dragRef.current = { ...current, x: event.clientX, y: event.clientY, moved }
          setDrag(value => value ? { ...value, x: event.clientX, y: event.clientY, moved } : value)
        }
        const up = event => {
          if (event.pointerId !== drag.pointerId) return
          const current = dragRef.current
          const moved = current && (current.moved || Math.hypot(event.clientX - current.startX, event.clientY - current.startY) > 5)
          if (moved) {
            clickSuppressRef.current = true
            setPending(null)
            resolveDrop(current.side, current.model, event.clientX, event.clientY)
          }
          dragRef.current = null
          setDrag(null)
        }
        const cancel = event => {
          if (event.pointerId !== drag.pointerId) return
          clickSuppressRef.current = true
          dragRef.current = null
          setDrag(null)
          setPending(null)
        }
        window.addEventListener('pointermove', move)
        window.addEventListener('pointerup', up)
        window.addEventListener('pointercancel', cancel)
        return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel) }
      }, [drag, connect])
      React.useEffect(() => {
        const clear = () => { clickSuppressRef.current = true; dragRef.current = null; setDrag(null); setPending(null) }
        const keydown = event => { if (event.key === 'Escape') clear() }
        window.addEventListener('keydown', keydown)
        window.addEventListener('blur', clear)
        return () => { window.removeEventListener('keydown', keydown); window.removeEventListener('blur', clear) }
      }, [])
      const choosePort = (side, model) => {
        if (disabled || connectDisabled || model.missing) return
        const chosen = endpoint(side, model)
        if (!pending || pending.side === side) { setPending(chosen); return }
        if (side === 'target') connect(model, pending.model)
        else connect(pending.model, model)
      }
      const startDrag = (event, side, model) => {
        if (disabled || connectDisabled || model.missing || event.button !== 0) return
        clickSuppressRef.current = null
        const start = { side, model, pointerId: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, moved: false }
        dragRef.current = start
        setDrag(start)
        event.currentTarget.setPointerCapture(event.pointerId)
      }
      const port = (side, model, ref) => {
        const key = refKey(model)
        const isPending = pending?.side === side && sameRef(pending.model, model)
        return h('button', {
          key: `port:${side}:${key}`, ref: element => ref(key, element), type: 'button', disabled: disabled || connectDisabled || model.missing,
          'data-blueprint-port': side, 'data-model-key': key, 'data-image-bridge-port': side,
          'aria-label': format(t, side === 'target' ? 'targetPort' : 'visionPort', { model: `${model.provider} · ${model.name}` }),
          'aria-pressed': isPending, title: t(side === 'target' ? 'targetPortTitle' : 'visionPortTitle'),
          onPointerDown: event => startDrag(event, side, model), onClick: event => {
            const suppressed = clickSuppressRef.current
            clickSuppressRef.current = null
            if (suppressed && event.detail > 0) {
              event.preventDefault()
              event.stopPropagation()
              return
            }
            choosePort(side, model)
          },
          style: { position: 'absolute', top: '50%', ...(side === 'target' ? { right: '-9px' } : { left: '-9px' }), transform: 'translateY(-50%)', width: '18px', height: '18px', borderRadius: '50%', border: `3px solid ${isPending ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-border-l2)'}`, background: 'var(--dsw-alias-bg-base)', padding: 0, touchAction: 'none', cursor: disabled || connectDisabled ? 'default' : 'crosshair', zIndex: 3 },
        })
      }
      const node = (side, model) => {
        const key = refKey(model)
        const isVision = side === 'vision'
        const override = isVision ? draft.visionTokenLimits.find(item => sameRef(item.vision, model)) : null
        const providerHasLimit = model.defaultMaxTokensKnown === true && Number.isSafeInteger(model.defaultMaxTokens) && model.defaultMaxTokens > 0
        const providerLimit = providerHasLimit ? model.defaultMaxTokens : 4096
        const effectiveLimit = override?.maxTokens ?? providerLimit
        const source = override ? 'tokenCustom' : providerHasLimit ? 'tokenProviderDefault' : 'tokenFallback'
        const editing = isVision && tokenSetting?.key === key
        const inputValid = editing && validInteger(tokenSetting.value, 1, 1000000)
        const panelId = `vision-token-${encodeURIComponent(key)}`
        const buttonLabel = format(t, 'tokenButtonLabel', { model: `${model.provider} · ${model.model}` })
        const applyToken = () => {
          if (!inputValid || disabled) return
          const maxTokens = Number(tokenSetting.value)
          change(current => ({
            ...current,
            visionTokenLimits: [...current.visionTokenLimits.filter(item => !sameRef(item.vision, model)), { vision: refOf(model), maxTokens }]
              .sort((a, b) => refKey(a.vision).localeCompare(refKey(b.vision))),
          }))
          closeTokenSetting(key)
        }
        const useProviderDefault = () => {
          if (disabled) return
          change(current => ({ ...current, visionTokenLimits: current.visionTokenLimits.filter(item => !sameRef(item.vision, model)) }))
          closeTokenSetting(key)
        }
        return h('div', {
          key: `${side}:${key}`, 'data-image-bridge-node': side, 'data-model-key': key,
          style: { position: 'relative', margin: '7px 9px', padding: '9px 13px', minHeight: '50px', boxSizing: 'border-box', border: `1px solid ${model.missing ? color.warn : color.border}`, borderRadius: '8px', background: 'var(--dsw-alias-bg-layer-2)', overflowWrap: 'anywhere', fontSize: '13px', lineHeight: 1.4 },
        },
        isVision ? port('vision', model, visionRefs) : port('target', model, targetRefs),
        h('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '5px' } },
          h('div', { style: { minWidth: 0, fontWeight: 600 } }, model.name),
          isVision ? h('button', {
            ref: element => element ? tokenButtonRefs.current.set(key, element) : tokenButtonRefs.current.delete(key),
            type: 'button', disabled, 'aria-label': buttonLabel, 'aria-expanded': editing,
            ...(editing ? { 'aria-controls': panelId } : {}),
            onClick: () => editing ? closeTokenSetting(key) : setTokenSetting({ key, value: String(effectiveLimit) }),
            style: buttonStyle(false, disabled),
          }, t('configureModelTokens')) : null,
        ),
        h('div', { style: { ...hintStyle, margin: '2px 0 0', fontSize: '11px' } }, `${model.providerName}${model.providerName !== model.provider ? ` · ${model.provider}` : ''}${model.name !== model.model ? ` · ${model.model}` : ''}`),
        isVision ? h('p', { style: { ...hintStyle, marginTop: '5px' } }, format(t, 'tokenSummary', { count: effectiveLimit, source: t(source) })) : null,
        isVision && editing ? h('section', {
          id: panelId, role: 'region', 'aria-label': buttonLabel, style: { ...boxStyle, display: 'grid', gap: '7px', marginTop: '8px', padding: '8px' },
          onKeyDown: event => { if (event.key === 'Escape') { event.stopPropagation(); closeTokenSetting(key) } },
        },
          h('p', { style: { ...hintStyle, margin: 0 } }, t('tokenScope')),
          h('label', { htmlFor: `${panelId}-input`, style: titleStyle }, t('tokenInput')),
          h('input', {
            id: `${panelId}-input`, type: 'number', inputMode: 'numeric', min: 1, max: 1000000, step: 1,
            autoFocus: true, value: tokenSetting.value, disabled, 'aria-invalid': !inputValid,
            'aria-describedby': `${panelId}-hint`, style: inputStyle(disabled),
            onChange: event => setTokenSetting(current => current?.key === key ? { ...current, value: event.target.value } : current),
          }),
          h('p', { id: `${panelId}-hint`, style: { ...hintStyle, margin: 0, color: inputValid ? color.secondary : color.error } },
            !inputValid ? t('invalidTokenInput') : providerHasLimit
              ? format(t, 'tokenProviderHint', { count: model.defaultMaxTokens })
              : t(model.defaultMaxTokensKnown ? 'tokenFallbackHint' : 'tokenUnknownHint')),
          h('div', { style: actionsStyle },
            h('button', { type: 'button', disabled: disabled || !inputValid, onClick: applyToken, style: buttonStyle(true, disabled || !inputValid) }, t('applyTokens')),
            h('button', { type: 'button', disabled, onClick: useProviderDefault, style: buttonStyle(false, disabled) }, t('useProviderDefault')),
            h('button', { type: 'button', disabled, onClick: () => closeTokenSetting(key), style: buttonStyle(false, disabled) }, t('closeTokenEditor')),
          ),
        ) : null,
        model.missing ? h('div', { style: { marginTop: '4px', color: color.warn, fontSize: '11px' } }, t('connectionUnavailable')) : null,
        model.duplicate ? h('div', { role: 'alert', style: { marginTop: '4px', color: color.error, fontSize: '11px' } }, t('duplicateTarget')) : null,
        )
      }
      const column = (side, models) => h('section', { key: side, style: { minWidth: '280px', position: 'relative', border: `1px solid ${color.border}`, borderRadius: '10px', padding: '12px 6px', background: 'var(--dsw-alias-bg-layer-1)' } },
        h('h4', { style: { ...titleStyle, padding: '0 8px 8px' } }, t(side === 'target' ? 'targets' : 'vision')),
        h('p', { style: { ...hintStyle, padding: '0 8px', margin: '0 0 8px' } }, t(side === 'target' ? 'targetColumnHint' : 'visionColumnHint')),
        models.length === 0 ? h('p', { style: { ...hintStyle, padding: '8px' } }, t(query ? 'noMatches' : side === 'target' ? 'noTargets' : 'noVisionModels')) : null,
        grouped(models).map(group => h('div', { key: group.provider, style: { marginBottom: '8px' } },
          h('div', { style: { padding: '6px 8px', fontSize: '12px', fontWeight: 600, overflowWrap: 'anywhere', color: color.secondary } }, group.name, group.name !== group.provider ? ` · ${group.provider}` : ''),
          group.models.map(model => node(side, model)),
        )),
      )
      const pathFor = (from, to) => `M ${from.x} ${from.y} C ${from.x + 90} ${from.y}, ${to.x - 90} ${to.y}, ${to.x} ${to.y}`
      const edges = draft.connections.map((connection, index) => {
        const from = geometry.targets[refKey(connection.target)]
        const to = geometry.vision[refKey(connection.vision)]
        if (!from || !to) return null
        return h('g', { key: `${refKey(connection.target)}:${index}` },
          h('path', { d: pathFor(from, to), fill: 'none', stroke: 'var(--dsw-alias-brand-primary)', strokeWidth: 3, strokeOpacity: 0.68 }),
          h('path', { d: pathFor(from, to), fill: 'none', stroke: 'transparent', strokeWidth: 18 }),
        )
      })
      const activePoint = drag ? (() => {
        const root = stageRef.current?.getBoundingClientRect()
        if (!root) return null
        return { x: drag.x - root.left, y: drag.y - root.top }
      })() : null
      const dragStart = drag ? geometry[drag.side === 'target' ? 'targets' : 'vision'][refKey(drag.model)] : null
      const preview = activePoint && dragStart ? drag.side === 'target' ? pathFor(dragStart, activePoint) : pathFor(activePoint, dragStart) : null
      const disconnect = model => change(current => ({ ...current, connections: current.connections.filter(item => !sameRef(item.target, model)) }))
      return h('div', { 'data-image-bridge-blueprint': '', style: { display: 'grid', gap: '10px', minWidth: 0 } },
        h('div', { style: { ...hintStyle, margin: 0 } }, t('blueprintInstructions')),
        h('div', { ref: scrollRef, 'data-blueprint-scroll': '', onScroll: measure, style: { position: 'relative', minWidth: 0, overflowX: 'auto', overflowY: 'hidden', padding: '16px', borderRadius: '10px', border: `1px solid ${color.border}`, backgroundColor: 'var(--dsw-alias-bg-base)', backgroundImage: 'radial-gradient(var(--dsw-alias-border-l2) 1px, transparent 1px)', backgroundSize: '18px 18px' } },
          h('div', { ref: stageRef, 'data-blueprint-stage': '', style: { position: 'relative', width: 'max(100%, 760px)', minHeight: `${Math.max(440, Math.max(targets.length, visions.length) * 76 + 100)}px`, display: 'grid', gridTemplateColumns: 'minmax(280px, 1fr) minmax(280px, 1fr)', gap: 'clamp(100px, 18vw, 240px)' } },
            h('svg', { 'aria-hidden': 'true', style: { position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible', pointerEvents: 'none', zIndex: 1 } },
              ...edges,
              preview ? h('path', { d: preview, fill: 'none', stroke: 'var(--dsw-alias-state-warn-primary)', strokeWidth: 3, strokeDasharray: '7 6', strokeLinecap: 'round' }) : null,
            ),
            column('target', targets), column('vision', visions),
          ),
        ),
        pending ? h('div', { role: 'status', style: { ...boxStyle, padding: '8px 10px' } }, format(t, 'connectionPending', { side: t(pending.side === 'target' ? 'targets' : 'vision') })) : null,
        draft.connections.length > 0 ? h('section', { 'aria-label': t('connections'), style: { ...boxStyle, display: 'grid', gap: '6px' } },
          h('h4', { style: { ...titleStyle, marginBottom: '2px' } }, t('connections')),
          draft.connections.map((connection, index) => h('div', { key: `${refKey(connection.target)}:${index}`, 'data-image-bridge-connection': '', style: { ...actionsStyle, justifyContent: 'space-between', minWidth: 0, padding: '5px 0', borderTop: `1px solid ${color.border}` } },
            h('span', { style: { minWidth: 0, overflowWrap: 'anywhere', fontSize: '12px' } }, `${connection.target.provider} · ${connection.target.model} → ${connection.vision.provider} · ${connection.vision.model}`),
            h('button', { type: 'button', disabled, onClick: () => disconnect(connection.target), style: buttonStyle(false, disabled), 'aria-label': format(t, 'disconnect', { model: `${connection.target.provider} · ${connection.target.model}` }) }, t('disconnectButton')),
          )),
        ) : null,
      )
    }
    function ImageBridgeForm({ t, form }) {
      const state = form.state
      const ready = state.status !== 'loading' && state.status !== 'unavailable'
      const accepted = configOf(state.value)
      const acceptedKey = JSON.stringify(accepted)
      const [editor, setEditor] = React.useState(() => editorOf(accepted, state.revision))
      const [saving, setSaving] = React.useState(false)
      const [pendingSave, setPendingSave] = React.useState(null)
      const [result, setResult] = React.useState(null)
      const [search, setSearch] = React.useState('')
      const [tokenSetting, setTokenSetting] = React.useState(null)
      const alive = React.useRef(false)
      const savingRef = React.useRef(false)
      const latest = React.useRef(null)
      latest.current = { state, accepted }
      const catalog = useCatalog(ready)
      const groupName = React.useId()
      const dirty = isDirty(editor)

      React.useEffect(() => {
        alive.current = true
        return () => { alive.current = false }
      }, [])
      React.useEffect(() => {
        if (!ready || saving) return
        if (pendingSave !== null) {
          if (acceptedKey === pendingSave.key) {
            setEditor(editorOf(accepted, state.revision))
            setPendingSave(null)
            setResult('saved')
          } else if (!Object.is(state.revision, pendingSave.revision)) {
            setPendingSave(null)
            setResult('conflict')
          }
          return
        }
        if (!dirty) setEditor(editorOf(accepted, state.revision))
      }, [ready, acceptedKey, state.revision, dirty, saving, pendingSave])

      if (state.status === 'loading') return h('p', { role: 'status', style: hintStyle }, t('loadingSettings'))
      if (state.status === 'unavailable') return h('p', { style: hintStyle }, t('unavailable'))

      const writable = state.writable === true
      const busy = !writable || saving || pendingSave !== null
      const draft = editor.draft
      const conflict = dirty && (!Object.is(editor.revision, state.revision) || result === 'conflict')
      const validTokens = draft.visionTokenLimits.every(item => validInteger(item.maxTokens, 1, 1000000))
      const validTimeout = validInteger(draft.timeoutMs, 1000, 300000)
      const duplicateTargets = new Set()
      const seenTargets = new Set()
      for (const connection of draft.connections) {
        const key = refKey(connection.target)
        if (seenTargets.has(key)) duplicateTargets.add(key)
        seenTargets.add(key)
      }
      const visionRequired = draft.enabled && draft.connections.length > 0 && draft.connections.some(connection => !isRef(connection.vision))
      const saveDisabled = busy || !dirty || conflict || !validTokens || !validTimeout || visionRequired || duplicateTargets.size > 0
      const data = catalog.data
      const unverified = (model) => catalog.status !== 'ready' || data?.failures.some(failure => failure.provider === model.provider) === true
      const query = search.trim().toLocaleLowerCase()

      const change = (update) => {
        if (busy || savingRef.current) return
        setEditor((current) => {
          const snapshot = isDirty(current) ? current : editorOf(latest.current.accepted, latest.current.state.revision)
          return { ...snapshot, draft: update(snapshot.draft) }
        })
        setResult(null)
      }
      const reload = () => {
        if (busy || savingRef.current) return
        setEditor(editorOf(latest.current.accepted, latest.current.state.revision))
        setResult(null)
      }
      const rebase = () => {
        if (busy || savingRef.current) return
        setEditor((current) => ({ ...current, base: latest.current.accepted, revision: latest.current.state.revision }))
        setResult(null)
      }
      const save = async () => {
        if (saveDisabled || savingRef.current) return
        // The draft's original revision fences this atomic write; never rebase it
        // silently to the most recent props when another editor changes the row.
        if (!Object.is(editor.revision, latest.current.state.revision)) { setResult('conflict'); return }
        const desired = {
          enabled: draft.enabled,
          connections: draft.connections.map(connection => ({ target: refOf(connection.target), vision: refOf(connection.vision) })).sort((a, b) => refKey(a.target).localeCompare(refKey(b.target))),
          visionTokenLimits: draft.visionTokenLimits.map(item => ({ vision: refOf(item.vision), maxTokens: Number(item.maxTokens) })).sort((a, b) => refKey(a.vision).localeCompare(refKey(b.vision))),
          timeoutMs: Number(draft.timeoutMs),
        }
        const ops = [
          ...Object.entries(desired).map(([field, value]) => ({ op: 'set', path: [field], value })),
          { op: 'set', path: ['targets'], value: [] },
          { op: 'set', path: ['vision'], value: null },
          { op: 'set', path: ['maxTokens'], value: null },
        ]
        savingRef.current = true
        setSaving(true)
        setResult(null)
        try {
          const acceptedAll = await form.mutate(ops, editor.revision)
          if (!alive.current) return
          if (acceptedAll === true) setPendingSave({ key: JSON.stringify(desired), revision: editor.revision })
          else setResult(Object.is(editor.revision, latest.current.state.revision) ? 'failed' : 'conflict')
        } catch {
          if (alive.current) setResult(Object.is(editor.revision, latest.current.state.revision) ? 'failed' : 'conflict')
        } finally {
          savingRef.current = false
          if (alive.current) setSaving(false)
        }
      }

      return h('div', { 'data-image-bridge-config': '', style: { display: 'grid', gap: '18px', minWidth: 0, color: color.primary, fontFamily: 'inherit' } },
        h('div', null,
          h('label', { style: { ...choiceStyle, padding: 0, fontWeight: 600 } },
            h('input', { type: 'checkbox', checked: draft.enabled, disabled: busy, style: checkStyle, onChange: (event) => { const enabled = event.target.checked; change((current) => ({ ...current, enabled })) } }),
            t('enabled'),
          ),
          h('p', { style: hintStyle }, t('enabledHint')),
        ),
        h('p', { style: { ...hintStyle, ...boxStyle, margin: 0, color: color.warn } }, t('notice')),
        h('section', { 'aria-label': t('directory'), style: { minWidth: 0 } },
          h('div', { style: { ...actionsStyle, justifyContent: 'space-between' } },
            h('input', { type: 'search', value: search, placeholder: t('search'), 'aria-label': t('search'), autoComplete: 'off', style: { ...inputStyle(false), flex: '1 1 auto', minWidth: 0 }, onChange: (event) => setSearch(event.target.value) }),
            h('button', { type: 'button', disabled: catalog.status === 'loading', onClick: catalog.refresh, style: buttonStyle(false, catalog.status === 'loading') }, t(catalog.status === 'error' ? 'retry' : 'refresh')),
          ),
          catalog.status === 'loading' ? h('p', { role: 'status', style: hintStyle }, t('loadingCatalog')) : null,
          catalog.status === 'error' ? h('div', { role: 'alert', style: { ...hintStyle, color: color.error } },
            h('p', { style: { margin: '8px 0 0' } }, t('catalogFailed')),
            h('p', { style: { margin: '4px 0 0' } }, catalog.error?.kind === 'http'
              ? format(t, 'catalogHttp', { status: catalog.error.status }) : t(catalog.error?.kind === 'format' ? 'catalogInvalid' : 'catalogNetwork')),
          ) : null,
          data !== null && data.failures.length > 0 ? h('div', { style: { ...boxStyle, marginTop: '8px' } },
            h('p', { style: { ...hintStyle, margin: 0, color: color.warn } }, t('partialFailures')),
            h('ul', { style: { ...hintStyle, paddingLeft: '18px' } }, data.failures.map((failure, index) => h('li', { key: `${failure.provider}:${index}` }, `${failure.provider}: ${failure.message}`))),
          ) : null,
        ),
        h(Blueprint, { data: data ?? { targets: [], vision: [], failures: [] }, draft, disabled: busy, connectDisabled: busy || catalog.status !== 'ready', query, change, tokenSetting, setTokenSetting, t }),
        draft.connections.length === 0 ? h('p', { role: 'status', style: { ...hintStyle, margin: 0 } }, t('blueprintEmpty')) : null,
        duplicateTargets.size > 0 ? h('p', { role: 'alert', style: { ...hintStyle, color: color.error } }, t('duplicateTarget')) : null,
        visionRequired ? h('p', { role: 'alert', style: { ...hintStyle, color: color.warn } }, t('visionNeeded')) : null,
        h('details', { style: boxStyle },
          h('summary', { style: { ...titleStyle, cursor: 'pointer' } }, t('advanced')),
          h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))', gap: '14px', marginTop: '12px' } },
            [['timeoutMs', 'timeout', 'timeoutHint', 1000, 300000, validTimeout, 'invalidTimeout']].map(([field, label, hint, min, max, valid, error]) => h('div', { key: field },
              h('label', { htmlFor: `${groupName}-${field}`, style: { ...titleStyle, display: 'block', marginBottom: '4px' } }, t(label)),
              h('input', { id: `${groupName}-${field}`, type: 'number', inputMode: 'numeric', min, max, step: 1, value: draft[field], disabled: busy, 'aria-invalid': !valid, 'aria-describedby': `${groupName}-${field}-hint`, style: inputStyle(busy), onChange: (event) => { const value = event.target.value; change((current) => ({ ...current, [field]: value })) } }),
              h('p', { id: `${groupName}-${field}-hint`, style: { ...hintStyle, color: valid ? color.secondary : color.error } }, t(valid ? hint : error)),
            )),
          ),
        ),
        conflict ? h('div', { role: 'alert', style: boxStyle },
          h('p', { style: { ...hintStyle, margin: 0, color: color.warn } }, t('conflict')),
          h('div', { style: { ...actionsStyle, marginTop: '8px' } },
            h('button', { type: 'button', disabled: busy, onClick: reload, style: buttonStyle(false, busy) }, t('reloadSaved')),
            h('button', { type: 'button', disabled: busy, onClick: rebase, style: buttonStyle(false, busy) }, t('keepDraft')),
          ),
        ) : null,
        h('div', null,
          h('div', { style: actionsStyle },
            h('button', { type: 'button', disabled: saveDisabled, onClick: save, style: buttonStyle(true, saveDisabled) }, t(saving ? 'saving' : 'save')),
            dirty && !conflict ? h('button', { type: 'button', disabled: busy, onClick: reload, style: buttonStyle(false, busy) }, t('discard')) : null,
            !writable ? h('span', { style: hintStyle }, t('readOnly')) : dirty && !saving && pendingSave === null ? h('span', { style: hintStyle }, t('unsaved')) : null,
          ),
          h('p', { style: hintStyle }, t('saveHint')),
          result === 'failed' ? h('p', { role: 'alert', style: { ...hintStyle, color: color.error } }, t('saveFailed')) : null,
          pendingSave !== null ? h('p', { role: 'status', style: hintStyle }, t('awaitingSave')) : null,
          result === 'saved' ? h('p', { role: 'status', style: { ...hintStyle, color: color.success } }, t('saved')) : null,
        ),
      )
    }

    function SharedImageBridgeForm({ t, sharedForm }) {
      const subscribe = React.useCallback(listener => sharedForm.subscribe(listener), [sharedForm])
      const getSnapshot = React.useCallback(() => sharedForm.getSnapshot(), [sharedForm])
      const state = React.useSyncExternalStore(subscribe, getSnapshot)
      const mutate = React.useCallback((ops, revision) => sharedForm.mutate(ops, revision), [sharedForm])
      return h(ImageBridgeForm, { t, form: { state, mutate } })
    }
    function ImageBridgeCard({ view, t, form, fallbackForm }) {
      if (view === 'summary') return t('summary')
      if (form?.state && typeof form.mutate === 'function') return h(ImageBridgeForm, { t, form })
      if (fallbackForm) return h(SharedImageBridgeForm, { t, sharedForm: fallbackForm })
      return h('p', { style: hintStyle }, t('unavailable'))
    }
    return {
      inject: ['slots', 'locale', 'configForms'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { en, zh }), 'image-bridge: dictionaries')
        const sharedForm = ctx.configForms.get('image-bridge')
        const faces = () => ({ fallbackForm: sharedForm })
        const pages = [
          ['plugins.bundle.config', '@local/dsh-image-bridge'],
          ['plugins.row.config', '@local/dsh-image-bridge#image-bridge'],
        ]
        ctx.effect(() => {
          const disposers = pages.map(([name, key]) => ctx.slots.inject(name, () => ctx.slots.register({
            name, key, locale: NS, inject: faces,
          }, ImageBridgeCard)))
          return () => { for (const dispose of disposers) dispose() }
        }, 'image-bridge: configuration pages')
        ctx.inject(['cordisInspect'], scope => {
          scope.effect(() => scope.cordisInspect.register({
            manifest: {
              id: 'ImageBridgeUi', description: 'Read-only diagnostics for the image bridge model picker in this page.',
              methods: [{ name: 'getState', description: 'Read current form readiness, model-directory response and mounted picker counts.', inputSchema: { type: 'object', properties: {}, additionalProperties: false }, outputSchema: { description: 'Current image bridge page state; no credentials or conversation content.' } }],
            },
            async query(method, _input, { signal }) {
              if (method !== 'getState') throw new Error('Unknown image bridge UI inspection method.')
              const state = sharedForm.getSnapshot()
              const url = new URL('api/dsh-image-bridge/catalog', document.baseURI)
              let catalog
              let status = null
              try {
                const response = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]) })
                status = response.status
                const data = readCatalog(await response.json())
                catalog = { status, targets: data.targets, vision: data.vision, failures: data.failures }
              } catch (error) {
                catalog = { status, error: error instanceof Error ? error.message : String(error) }
              }
              return {
                version: '1.2.3', catalogUrl: `${url.protocol}//${url.host}${url.pathname}`,
                form: { status: state.status, writable: state.writable, revision: state.revision ?? null }, catalog,
                mounted: {
                  blueprints: document.querySelectorAll('[data-image-bridge-blueprint]').length,
                  targetNodes: document.querySelectorAll('[data-image-bridge-node="target"]').length,
                  visionNodes: document.querySelectorAll('[data-image-bridge-node="vision"]').length,
                  connections: document.querySelectorAll('[data-image-bridge-connection]').length,
                },
              }
            },
          }), 'image-bridge: read-only UI inspection')
        })
      },
    };
  },
})
