## LangChain v1 与 LangGraph 的清晰分层

现代 Python 生态中，LangChain Inc. 已将架构明确拆分为三层，不再推荐早期晦涩的旧式链（`LLMChain` / 复杂管道）：

- **LangChain v1**：模型与工具抽象层。提供 `init_chat_model()` 统一接入多家模型、结构化输出、`create_agent` 与 **Middleware 拦截器**，以及通过 `langchain-mcp-adapters` 对接 MCP Server。
- **LangGraph**：底层运行时与有环状态机。负责显式状态管理、**Checkpointer 持久化与时间旅行调试**、原生 **`interrupt()` 人工审批（HITL）**、流式事件输出与 Subgraph 多智能体协作。
- **Deep Agents**：构建在 LangGraph 之上的长周期 Harness 层（下一节详述）。

## StateGraph 核心模式：状态、循环与人工审批

下面演示一个标准的 **LangGraph 状态图**：检索证据 → 若涉及写操作则通过 `interrupt()` 暂停等待人工批准 → 批准后执行并结束。

~~~mermaid
flowchart LR
  A["retrieve 检索证据"] --> B{"是否足够且需写操作？"}
  B -- 证据不足 --> A
  B -- 需人工审批 --> C["human_approval (interrupt)"]
  C -- 批准 --> D["execute_action"]
  C -- 拒绝 --> E["cancel_action"]
~~~

~~~python
from typing import Annotated, TypedDict
from operator import add
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import Command, interrupt


class SupportState(TypedDict):
    question: str
    evidences: Annotated[list[str], add]
    approved: bool
    answer: str


def retrieve(state: SupportState) -> dict:
    return {"evidences": [f"命中文档：{state['question']}"]}


def human_approval(state: SupportState) -> dict:
    # 暂停图执行并将当前状态持久化到 Checkpointer，等待外部传入审批结果
    decision = interrupt({"action": "restart_pod", "evidences": state["evidences"]})
    return {"approved": bool(decision.get("approved"))}


def finalize(state: SupportState) -> dict:
    if not state.get("approved"):
        return {"answer": "操作已取消，未执行变更。"}
    return {"answer": "已获人工批准并执行完成。"}


builder = StateGraph(SupportState)
builder.add_node("retrieve", retrieve)
builder.add_node("human_approval", human_approval)
builder.add_node("finalize", finalize)
builder.add_edge(START, "retrieve")
builder.add_edge("retrieve", "human_approval")
builder.add_edge("human_approval", "finalize")
builder.add_edge("finalize", END)

graph = builder.compile(checkpointer=InMemorySaver())
# 恢复执行时使用相同 thread_id：
# graph.invoke(Command(resume={"approved": True}), config={"configurable": {"thread_id": "t-1"}})
~~~

## 工程选型与离线测试

- **何时手写 Loop，何时上 LangGraph**：简单 1–3 步问答/工具调用，用原生 Python 循环更轻；需要**长周期断点续跑、人工审批暂停恢复、复杂回环与多分支 Subgraph** 时上 LangGraph。
- **确定性测试**：用 `FakeListChatModel` 或本地 Stub 替换真实模型节点，在 `pytest` 中离线验证图路径分支、`interrupt()` 暂停与 `Command(resume=...)` 恢复（生产持久化把 `InMemorySaver` 替换为 `PostgresSaver`）。

## 验收标准

1. 说明 `TypedDict` + `Annotated[list[str], add]`（Reducer）在多节点并行更新状态时的作用。
2. 解释 `thread_id` 与 Checkpointer 如何配合实现服务重启后的断点续跑，以及在哪些场景下不该直接把大对象塞进 Checkpoint 状态。
