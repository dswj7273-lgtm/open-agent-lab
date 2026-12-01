## 项目背景与需求

构建一个面向运维与研发排查的多工具 Agent：只读查询类操作由模型自动编排执行；涉及变更或高风险动作时，工作流自动暂停等待人工批准后再继续执行。

## 架构与技术选型

- 编排运行时：**LangGraph（`StateGraph` + Checkpointer + `interrupt()`）**
- 工具连接：**FastMCP Server + `langchain-mcp-adapters`**（含基于 `SKILL.md` 的 SOP 提示）
- 契约校验：**Pydantic v2**
- 测试：通过离线 Mock 模型与内存 Checkpointer 跑通确定性单测。

## 开发任务

1. 用 FastMCP 暴露只读产品目录、日志摘要和需审批的变更建议工具，并设置参数边界与超时。
2. 用 LangGraph 构建「检索/工具调用 → 条件路由 → `interrupt()` 人工审批 → 执行收敛」状态图，限制单次最大步数。
3. 覆盖工具无结果、参数非法、超时、拒绝审批与服务重启后按 `thread_id` 恢复执行。

## 参考代码与知识

参阅[LangChain v1 与 LangGraph 状态编排](/knowledge/langgraph-workflows)与[MCP 协议原理与 FastMCP 实战](/knowledge/mcp-protocol)。

## 测试与验收

用三组固定输入（正常完成、审批拒绝、工具空结果/超步数熔断）核对调用轨迹与 Checkpointer 状态持久化。在项目 README 中记录架构、启动方式、验收命令和环境配置。
