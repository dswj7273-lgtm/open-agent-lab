## 从真实问题定义验收

选择十条技术支持问题，标注所需证据、正确结论、用户权限角色和缺失信息。把版本说明、历史工单和安装文档作为三个来源，保留来源、版本与可见范围（ACL）。

## 架构与迭代顺序

推荐技术栈：**Python 3.11+（`uv`）、FastAPI + SSE、LangGraph、FastMCP、PostgreSQL + pgvector、React**。

1. **混合检索与权限 API**：构建 BM25 + pgvector RRF 混合检索，在检索阶段强制过滤用户 ACL，只返回带出处的片段。
2. **MCP 工具契约**：将产品版本与发布记录封装为只读 FastMCP Server 工具，限定参数边界与超时。
3. **LangGraph 编排与 HITL**：用 `StateGraph` 串联「改写查询 → 检索判断 → 工具调用 → 引用生成」，对高风险工单操作加入 `interrupt()` 人工审批，并用 Checkpointer 支持断线恢复。
4. **AG-UI 交互与 OTel 评估**：前端通过 SSE 展示推理进度、工具调用状态与审批卡片；后端接入 OpenTelemetry GenAI 追踪与离线 Golden Set 回归。

## 交付物

项目应含架构图、最小种子数据、离线 Mock 测试集（不依赖真实 Key 可跑通图流转）、部署说明和两组评估对照结果。
