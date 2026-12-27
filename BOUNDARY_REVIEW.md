# 图片桥接边界检查报告（1.2.7）

## 结果

- 行为回归：49/49 通过（`bridge.test.js`、`read-image.test.js`、`routing.test.js`、`state-boundaries.test.js`）。
- 当前 DSH 状态转换集成：36/36 通过（`test/dsh-boundaries.cjs`）。
- 当前 DSH 端到端工具集成通过（`test/dsh-runtime.cjs`）：上传图片不自动触发视觉请求；主模型显式调用 `inspect_image` 后由关联视觉模型回答，答案作为工具结果进入会话历史；视觉请求的输出上限按视觉模型取值（provider 默认 8192、显式覆盖 2048 均按预期生效）。
- 跨会话附件伪造引用、无效映射、文件权限拒绝、后置策略拒绝均不会触发视觉读取/请求。

## 现场故障复核（1.2.3/1.2.4）

会话 `session-833e0580` 的日志显示：图片提示已被接受，但请求头中**没有 `inspect_image` 工具**，也没有桥接的文件提示；模型改用 `read_image` 读取附件对象路径（`attachments/v1/objects/...`，无扩展名）并拿到了 image 内容块——该内容在纯文本路由上被投影为文本，模型看不到像素，随后尝试安装 Pillow 自行解析 PNG。

两个缺陷叠加造成该现象：

1. **重载代际叠加**：热重载/重建插件时，新一代在旧一代释放前执行，`resolveNative` 捕获到的是旧一代的准入包装器，于是“原生能力”读回 `image`，桥接判定转为非纯文本：工具被隐藏、文件提示不再生成，而准入包装仍在生效。
2. **无扩展名图片路径**：`read_image` 的引导曾按扩展名判断，附件库的对象路径没有后缀，于是落回原生读取并返回 image 内容。

## 本次复现并修复

1. **会话发送图片被拒绝**：DSH 的 `SessionCommands.prompt` 在 `resolveModelInfo(...).inputModalities` 不含 `image` 时拒绝整条提示（`MODEL_DOES_NOT_SUPPORT_IMAGES`），此判断先于 `agent/pre-step`。插件在 Host 侧包装该能力查询：仅对已连线的纯文本主模型补报 `image`；模型能力未知时保持未知，原生已支持图片的路由原样返回。提供方适配器仍按其真实能力接收请求，图片被 DSH 投影为文本占位。
2. **重载代际隔离**：包装器携带真实解析器（`Symbol.for` 标记），新一代据其解包而不嵌套；每次 apply 在根上下文中认领“当前代际”，旧代际的监听器立即失效，并释放其仍占用的工具名，避免重载期间工具消失。代际卸载后包装器停止补报能力并还原原生方法。
3. **`read_image` 引导覆盖附件对象路径**：已连线纯文本模型请求已识别的图片路径时，在调用原生工具前返回 `IMAGE_UNSUPPORTED_MODEL` 并提示改用 `inspect_image`；无扩展名等歧义路径先交给原生读取，若结果携带 image 内容则替换为同一引导；原生格式错误原样返回。
4. **取消时的异步拒绝与监听清理**：已取消的 `AbortSignal` 仍会消费已启动依赖 Promise 的晚到拒绝；取消后立即移除监听。依赖操作支持延迟启动，已取消时不再启动后续阶段。
5. **取消和卸载等待**：图片目录/文件解析、stat、字节读取、附件读取和保存，以及视觉能力检查、请求准备和流读取均可被取消等待。`agent/pre-step` 与原生 `read_image` 提示钩子等待下游时也会响应取消，使卸载不被无限期等待。
6. **执行环境切换后的旧图片路径**：会话历史通知中的旧路径只映射到当前会话中真实存在的图片附件；多个附件共享该旧路径时拒绝猜测，并提示使用 `attachment:<attachmentId>`。回归测试确认不会读取新执行环境中同名的普通文件。
7. **按视觉模型设置输出上限**：新增 `visionTokenLimits`，按精确 provider/model 覆盖单个视觉模型的输出 token 上限；未设置时使用该模型在 provider 中配置的 `defaultMaxTokens`，provider 未配置或无法读取时回退 4096。旧的全局 `maxTokens` 是插件早期的共享默认值，不再迁移为每模型覆盖，下一次保存会清除该字段。

## 独立复核（1.2.5 → 1.2.6）

复审确认了四项需要处理的问题，本次已修正：

- **能力查询失败时不再放行图片字节**：`read_image` 钩子在原生能力查询异常时按“已连线即纯文本”处理并返回引导，避免把 image 内容块交给纯文本路由。
- **真实解析器只记录一次**：解析器在服务对象上以 `Symbol.for` 记录，后续代际不再从其他包装器推断原生能力。
- **遗留上限按值迁移**：仅当旧 `maxTokens` 不等于历史默认 4096 时才迁移为各视觉模型的覆盖值；未改动的安装继续使用 provider 默认。
- **重复的 `visionTokenLimits` 去重**：`readConfig` 按精确路由保留最后一条，手写 YAML 的重复项不再静默失效。

复审同时指出两项已知限制，已记录在下方“已知限制”，本次未改变其行为。

35 项 DSH 边界场景覆盖：真实 `AgentModel` 的当前请求头与待切换模型、会话恢复、同会话路由切换、原生视觉与未映射模型旁路、桥接禁用和断开、路由能力改变、图片提示准入与断开后恢复原生拒绝、原生 `read_image` 的图片/格式/无图片内容分支、能力查询失败时的拒绝、重载代际切换与重载后文件提示、连线更新竞争、适配器在准备期与流式期的替换、并发会话隔离、伪造附件引用、并发配置 revision、遗留上限迁移、各文件处理阶段取消、视觉流取消及插件卸载。

纯测试和集成使用受控文件及合成模型响应；不会调用外部付费视觉模型。集成脚本不运行完整 ReactLoopAgent 对话循环，也不代替浏览器验收。

## 已知限制

- DSH 的 `attachments.saveImage` 没有取消参数，忽略 signal 的底层文件/提供方操作也可能在桥接停止等待后继续运行。桥接不会继续处理或发送该结果，并会接住其晚到拒绝；不能保证外部后端操作被强制终止。
- 图片提示准入通过包装 `llm.resolveModelInfo` 实现：DSH 未提供准入 waterfall，因此这是当前唯一可在 Host 侧影响该判断的位置。包装只对已连线且原生声明为纯文本的路由补报 `image`；真实解析器在同一服务对象上只记录一次。若**其他插件**也包装该方法并补报 `image`，桥接会把该包装视为原生能力，从而隐藏工具——此情形未处理。
- 代际切换只保证“新代先就位、旧代后卸载”的顺序：若两份实例共存后先卸载新代，旧代已释放工具名且监听器失效，需要再次重载才能恢复。
- 准入验证覆盖到该判断实际读取的返回值（`resolveModelInfo(...).inputModalities` 含 `image`），另在真实工具流水线中验证了桥接工具可见性与 `read_image` 分支；未启动完整 `SessionCommands.prompt` 远程调用链路。
- 当前环境的 Chrome DevTools 不可连接，因此没有完成实际浏览器绘制、拖放和响应式布局验收。

## 复跑方式

在 DSH Desktop 环境设置 `DSH_NODE_EXECUTABLE`、`DSH_INSTALL_DIR`，并设置 `ELECTRON_RUN_AS_NODE=1`，然后运行：

```powershell
node --test --test-isolation=none plugins/dsh-image-bridge/test/bridge.test.js plugins/dsh-image-bridge/test/read-image.test.js plugins/dsh-image-bridge/test/routing.test.js plugins/dsh-image-bridge/test/state-boundaries.test.js
node plugins/dsh-image-bridge/test/dsh-boundaries.cjs
node plugins/dsh-image-bridge/test/dsh-runtime.cjs
```

安装插件包后，Host 的 `Config.listConfigs` 应显示该包 schema 已加载；只读 Client 诊断 `ImageBridgeUi.getState` 可报告模型目录、表单修订号及蓝图节点计数。

## DSH 0.3 迁移核对（1.4.0）

- 工具准入从 `ctx.tools.register(tool, { when })` 改为 `AgentToolRegistry`：插件只注册一次 `inspect_image`，把注册表 `include` 进自身作用域，再按每个 Agent 的当前路由调用 `set(agent, names)`；`agent/created`、`model/selection`、`request/header` 与 `agent-preset/selected` 都触发重算。新增 `test/dsh-tools-registry.cjs` 在已安装运行时中验证：连线的纯文本路由可见该工具，原生读图路由与未连线路由不可见，记录新的模型选择后随路由回切。
- Cordis 4 不再提供 `ctx.root` 字符串属性（访问会抛 `cannot get property "root" without inject`），代际租约改用 `ctx[Context.root]`。
- `test/dsh-runtime.cjs` 与 `test/dsh-boundaries.cjs` 依赖 0.3 已移除的 `ctx.tools.resolve` / `schemas`、`Session.create` 与旧 `ToolExecutionPipeline` 构造形式，本次未移植到新的会话构造与工具步骤 API；其中的会话日志断言仍可作为移植参照。

## DSH 0.4 迁移核对（1.5.0）

- 对照 0.4.0-rc.1 升级指南逐项核对：`agent/pre-step`、`agent/created`、`session/event` 的事件形状，`AgentToolRegistry` 与 `ctx.tools.include`，`ctx.settings` 的 `describe` / `mutate`，`connection.fetch.register` 的 `requestBody` 契约，以及 `@deepseek-ai/dsh-llm` 的 `createUserMessage`、`resolveImageAttachmentAccess`、`prepareCall` 与流式块形状均未变化，无需源码迁移。
- `engines.dsh` 提升到 `^0.4.0-rc.1`，peer 依赖对齐 0.4.0-rc.1（Cordis 4.3.0）。
- 在 0.4.0-rc.1 安装上重跑 `node --test --test-isolation=none test/*.test.js`（51 项）与 `test/dsh-tools-registry.cjs`（全部通过）。
