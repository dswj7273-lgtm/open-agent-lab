## 基于 OpenTelemetry GenAI 的标准化追踪

Agent 应用一次请求往往包含多次模型推理、向量检索与工具调用。传统的单条请求日志无法定位多跳链路里的性能与成本瓶颈。工业界普遍采用 **OpenTelemetry GenAI 语义约定（`gen_ai.*`）** 作为统一埋点标准，并将 Span 汇聚到 Langfuse、Arize Phoenix 或兼容 OTLP 的观测后端。

一次标准的 Agent Trace 至少包含三层 Span：

- **Agent Run Span**：记录 `request_id`、`user_id`、总耗时、最终状态与总 Token 成本。
- **LLM Span**：记录 `gen_ai.system`、`gen_ai.request.model`、`gen_ai.usage.input_tokens`、`gen_ai.usage.output_tokens`、缓存命中 Token 数与 TTFT（首字延迟）。
- **Tool / Retrieval Span**：记录工具名称、脱敏后的参数摘要、命中文档 ID、延迟与失败原因（禁止把 API Key 或 PII 明文写入 Trace）。

## 全链路评估：轨迹评估与 LLM-as-a-Judge

仅有检索指标（Recall@K / MRR）不足以评估多步 Agent。完整评估应覆盖三层：

1. **确定性断言**：结构化输出 Schema、工具入参合法性、是否触发预期护栏。
2. **轨迹评估（Trajectory Evaluation）**：对比 Agent 实际调用的工具序列与参考轨迹（是否选对工具、是否发生无意义死循环、是否在缺少权限时停止）。
3. **LLM-as-a-Judge**：使用固定裁判 Prompt + 评分量表（Rubric）评估事实忠实度（Faithfulness）与答案完整性，并将黄金评测集（Golden Dataset）接入 CI/CD 作为回归门禁。

## Token FinOps 与模型路由

- **分层路由**：简单意图分类与格式转换路由到轻量小模型（Flash/Mini），复杂规划与多跳推理再路由到大模型。
- **预算熔断**：为单次会话设置最大步数、最大 Token 消耗与超时阈值，超过预算优雅降级而非无限重试。

## 实战与验收

1. 固定同一组样例集，对比开启缓存与模型路由前后的 P50/P95 延迟与单次请求成本。
2. 为一次失败的 Agent 执行构造带脱敏 Trace 的复盘记录，能准确指出失败发生在检索、工具还是生成节点。
