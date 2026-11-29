# 图片桥接边界检查报告（1.2.4）

## 结果

- 行为回归：49/49 通过（`bridge.test.js`、`read-image.test.js`、`routing.test.js`、`state-boundaries.test.js`）。
- 当前 DSH 状态转换集成：30/30 通过（`test/dsh-boundaries.cjs`）。
- 当前 DSH 端到端工具集成通过（`test/dsh-runtime.cjs`）：上传图片不自动触发视觉请求；主模型显式调用 `inspect_image` 后由关联视觉模型回答，答案作为工具结果进入会话历史；视觉请求的输出上限按视觉模型取值（provider 默认 8192、显式覆盖 2048 均按预期生效）。
- 跨会话附件伪造引用、无效映射、文件权限拒绝、后置策略拒绝均不会触发视觉读取/请求。

## 本次复现并修复

1. **会话发送图片被拒绝**：DSH 的 `SessionCommands.prompt` 在 `resolveModelInfo(...).inputModalities` 不含 `image` 时拒绝整条提示（`MODEL_DOES_NOT_SUPPORT_IMAGES`），此判断先于 `agent/pre-step`。插件现在在 Host 侧包装该能力查询：仅对已连线的纯文本主模型补报 `image`，使提示被接受；模型能力未知时保持未知，原生已支持图片的路由原样返回。提供方适配器仍按其真实能力接收请求，图片被 DSH 投影为文本占位，再由桥接提示文件地址。插件自身的工具判断、模型目录与配置校验仍使用原生能力查询。
2. **原生 `read_image` 与新准入的冲突**：对已连线纯文本模型的图片路径，桥接在调用原生工具前返回 `IMAGE_UNSUPPORTED_MODEL` 并提示改用 `inspect_image`；非图片路径（如 PDF）仍交给原生工具返回格式错误。
3. **取消时的异步拒绝与监听清理**：已取消的 `AbortSignal` 仍会消费已启动依赖 Promise 的晚到拒绝；取消后立即移除监听。依赖操作支持延迟启动，已取消时不再启动后续阶段。
4. **取消和卸载等待**：图片目录/文件解析、stat、字节读取、附件读取和保存，以及视觉能力检查、请求准备和流读取均可被取消等待。`agent/pre-step` 与原生 `read_image` 提示钩子等待下游时也会响应取消，使卸载不被无限期等待。
5. **执行环境切换后的旧图片路径**：会话历史通知中的旧路径现在只映射到当前会话中真实存在的图片附件；多个附件共享该旧路径时拒绝猜测，并提示使用 `attachment:<attachmentId>`。回归测试确认不会读取新执行环境中同名的普通文件。
6. **按视觉模型设置输出上限**：新增 `visionTokenLimits`，按精确 provider/model 覆盖单个视觉模型的输出 token 上限；未设置时使用该模型在 provider 中配置的 `defaultMaxTokens`，provider 未配置或无法读取时回退 4096。旧的全局 `maxTokens` 是插件早期的共享默认值，不再迁移为每模型覆盖，避免把用户从未选择的 4096 固定到所有视觉模型；下一次保存会清除该字段。

## 状态与路由覆盖

30 项 DSH 边界场景覆盖：真实 `AgentModel` 的当前请求头与待切换模型、会话恢复、同会话路由切换、原生视觉与未映射模型旁路、桥接禁用和断开、路由能力改变、图片提示准入与断开后恢复原生拒绝、连线更新竞争、适配器在准备期与流式期的替换、并发会话隔离、伪造附件引用、并发配置 revision、各文件处理阶段取消、视觉流取消及插件卸载。

纯测试和集成使用受控文件及合成模型响应；不会调用外部付费视觉模型。集成脚本不运行完整 ReactLoopAgent 对话循环，也不代替浏览器验收。

## 已知限制

- DSH 的 `attachments.saveImage` 没有取消参数，忽略 signal 的底层文件/提供方操作也可能在桥接停止等待后继续运行。桥接不会继续处理或发送该结果，并会接住其晚到拒绝；不能保证外部后端操作被强制终止。
- 图片提示准入通过包装 `llm.resolveModelInfo` 实现：DSH 未提供准入 waterfall，因此这是当前唯一可在 Host 侧影响该判断的位置。包装只对已连线且原生声明为纯文本的路由补报 `image`，卸载时还原；若其他插件也包装该方法，回退顺序遵循注册顺序。
- 准入验证覆盖到该判断实际读取的返回值（`resolveModelInfo(...).inputModalities` 含 `image`），未启动完整 `SessionCommands.prompt` 远程调用链路。
- 当前环境的 Chrome DevTools 不可连接，因此没有完成实际浏览器绘制、拖放和响应式布局验收。

## 复跑方式

在 DSH Desktop 环境设置 `DSH_NODE_EXECUTABLE`、`DSH_INSTALL_DIR`，并设置 `ELECTRON_RUN_AS_NODE=1`，然后运行：

```powershell
node --test --test-isolation=none plugins/dsh-image-bridge/test/bridge.test.js plugins/dsh-image-bridge/test/read-image.test.js plugins/dsh-image-bridge/test/routing.test.js plugins/dsh-image-bridge/test/state-boundaries.test.js
node plugins/dsh-image-bridge/test/dsh-boundaries.cjs
node plugins/dsh-image-bridge/test/dsh-runtime.cjs
```

安装插件包后，Host 的 `Config.listConfigs` 应显示该包 schema 已加载；只读 Client 诊断 `ImageBridgeUi.getState` 可报告模型目录、表单修订号及蓝图节点计数。