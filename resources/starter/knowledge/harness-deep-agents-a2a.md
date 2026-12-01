## 什么是 Harness Engineering（手纲工程）

2026 年 Agent 工程最重要的共识之一是：**生产可靠性来自模型外围的“手纲（Harness）”，而不是祈祷模型永远不犯错**。所谓 Harness，是指围绕模型构建的一整套控制循环、上下文管理、沙箱限制、验证反馈与收敛机制。

## Deep Agents：长周期 Agent 的标准 Harness 模式

对于需要 20 步以上工具调用的深度研究、代码重构或复杂排障任务，单纯的 ReAct 循环容易半途跑偏或被海量中间结果撑爆上下文。**Deep Agents**（构建在 LangChain v1 + LangGraph 之上的 `create_deep_agent` 模式）总结了四项经典 Harness 组件：

1. **Todo 规划中间件（`write_todos`）**：强制模型先拆解子任务清单并持续更新状态，防止长链路执行中遗忘原始目标。
2. **虚拟文件系统卸载（Virtual Filesystem）**：网页抓取正文、长日志或搜索结果先落入工作区文件，上下文里只保留路径与摘要，模型需要时再按行 `read_file` / `grep`。
3. **Subagent 隔离委派**：把独立子调查交给子 Agent 在隔离上下文中跑完，只把精炼结论回传给主 Agent。
4. **自动摘要与 MCP 接入**：超长上下文自动触发摘要，并通过 `langchain-mcp-adapters` 接入外部工具。

## A2A（Agent2Agent）：水平方向的 Agent 协作协议

当系统跨部门或跨团队协作时，**MCP 负责纵向连工具，A2A 负责横向连 Agent**：

- **Agent Card（`/.well-known/agent.json`）**：每个对外协作的 Agent 服务发布能力卡片，声明名称、输入输出模态、技能描述与鉴权方式。
- **有状态长任务（Task）**：支持异步提交、进度轮询/流式推送（SSE）与多轮补充信息，让不同框架实现（Python LangGraph、Java AgentScope 等）的异构 Agent 能够互相委派任务。

~~~mermaid
flowchart TB
  User["用户 / 前端 (AG-UI)"] --> Host["主控 Agent (Harness / LangGraph)"]
  Host -- "A2A (水平协作)" --> Peer["外部专家 Agent (.well-known/agent.json)"]
  Host -- "MCP (垂直连接)" --> Tools["企业工具与数据源 (FastMCP)"]
  Host -- "Skills (SOP)" --> Skill["SKILL.md + 本地脚本"]
~~~

## 验收标准

1. 在同一个架构图里清晰区分 **MCP、Agent Skills、LangGraph、Deep Agents、A2A** 各自所处的层级与职责边界。
2. 说明为什么长周期任务需要把 4 万字的检索结果写进虚拟文件系统，而不是直接塞进消息列表。
