## 项目背景与需求

组合产品版本说明、历史工单与安装文档三个知识来源，交付一套企业级技术支持智能助手。系统按用户权限检索证据，按需通过 MCP 查询实时版本发布记录，对危险变更触发人工确认，并输出可追溯、可观测的排查建议。

## 架构与技术选型

- 后端：**Python 3.11+ (`uv`)、FastAPI、LangGraph、FastMCP、PostgreSQL + pgvector**
- 前端：**React + TypeScript（AG-UI 事件流：思考态、工具态、HITL 审批卡片）**
- 工程治理：**Guardrails 防间接注入、OpenTelemetry GenAI（`gen_ai.*`）、LLM-as-a-Judge 离线回归**

## 开发任务

1. 为三类资料建立带 ACL 权限和版本元数据的数据索引，接入 Agentic RAG 检索节点。
2. 搭建 LangGraph 主图与 FastMCP 只读工具，接入短期会话压缩、长期记忆隔离与 `interrupt()` 审批。
3. 联调 React AG-UI 流式前端，接入 OpenTelemetry Trace 采集与脱敏审计日志。
4. 构建涵盖正常、越权、间接注入、版本不匹配、证据缺失和工具超时的黄金测试集。

## 参考代码与知识

参阅[拆解企业技术支持助手](/knowledge/technical-support-design)与[OpenTelemetry GenAI、轨迹评估与 FinOps](/knowledge/observability)。

## 测试与验收

不依赖外网模型 Key 即可通过 Mock 运行全链路回归，并输出两组对照实验的 Recall@5、Trajectory 准确率与 P95 延迟对比报告。
