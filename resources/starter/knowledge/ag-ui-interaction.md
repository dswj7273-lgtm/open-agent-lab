## 超越纯文本气泡：AG-UI 交互协议

传统聊天机器人只需要向前端推送 `delta` 文本增量；但现代 Agent 界面需要同步**推理过程、工具执行状态、人工审批请求以及结构化卡片**。**AG-UI（Agent-User Interaction Protocol）** 代表了这一类前后端状态同步的标准化事件模型。

建议在 SSE 中使用有明确语义的联合事件类型（Discriminated Union）：

~~~typescript
type AgentEvent =
  | { type: 'thinking_delta'; text: string }
  | { type: 'tool_start'; callId: string; toolName: string; summary: string }
  | { type: 'tool_end'; callId: string; ok: boolean; durationMs: number }
  | { type: 'hitl_request'; interruptId: string; action: string; payload: Record<string, unknown> }
  | { type: 'text_delta'; text: string }
  | { type: 'done' }
  | { type: 'error'; message: string }
~~~

## 前端关键交互设计

- **思考态与正文分离**：将 `thinking_delta` 折叠展示在“思考过程”面板中，避免与最终结论混在一起，且支持刷新后独立还原状态。
- **工具进度可视化**：收到 `tool_start` 后渲染局部执行卡片，并在 `tool_end` 更新耗时与成功状态，降低长等待时的用户焦虑。
- **HITL 人工审批流**：当后端 LangGraph 触发 `interrupt()` 并下发 `hitl_request` 时，前端渲染「批准 / 拒绝 / 修改参数」交互卡片；用户点击后调用恢复接口携带 `thread_id` 与审批决策，继续流式接收后续响应。
- **Generative UI / A2UI 演进**：对于工单列表、差异对比、表单确认等场景，服务端可通过结构化事件驱动前端直接渲染强交互组件（或受控的嵌入式 UI），而不是让用户在纯 Markdown 文本里反复复制粘贴。

## 验收标准

1. 在 React 状态机中处理一次完整的「思考 → 工具调用 → HITL 暂停 → 审批恢复 → 文本输出」事件序列，确保切换会话不会串台。
2. 说明在用户点击「拒绝高风险操作」后，前端与后端状态应如何对齐并收敛。
