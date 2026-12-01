## 不套框架先看懂 Agent 本质

很多简单场景并不需要直接引入重型框架。所谓 ReAct / Tool-Use Agent，本质上就是一个**带停止条件和步数预算的 `while` 循环**：

1. 把系统指令、对话历史和可用工具清单发给模型。
2. 如果模型返回纯文本答案，结束循环并输出。
3. 如果模型返回工具调用请求，应用校验并执行工具，把工具结果作为新消息追加回历史，继续下一轮。
4. 达到 `max_steps` 上限时强制收敛，避免死循环烧光预算。

~~~mermaid
flowchart LR
  A["用户问题 + 消息历史"] --> B["调用模型"]
  B --> C{"返回工具调用？"}
  C -- 否 --> D["返回最终回答"]
  C -- 是 --> E{"超过 max_steps？"}
  E -- 是 --> F["触发预算熔断并降级"]
  E -- 否 --> G["校验并执行工具"] --> A
~~~

## 40 行零依赖最小 Agent Loop（含离线 Mock）

保存为 `native_loop.py` 并运行，不依赖任何第三方库或 API Key 即可验证循环与预算上限：

~~~python
from __future__ import annotations

from collections.abc import Callable


def run_agent_loop(
    question: str,
    model: Callable[[list[dict]], dict],
    tools: dict[str, Callable[..., str]],
    max_steps: int = 4,
) -> tuple[str, list[str]]:
    messages = [{"role": "user", "content": question}]
    trace: list[str] = []
    for step in range(1, max_steps + 1):
        reply = model(messages)
        tool_call = reply.get("tool_call")
        if not tool_call:
            return reply["content"], trace
        name = tool_call["name"]
        args = tool_call.get("args", {})
        trace.append(f"step={step}:{name}")
        if name not in tools:
            result = f"错误：未授权或不存在的工具 {name}"
        else:
            result = tools[name](**args)
        messages.append({"role": "assistant", "tool_call": tool_call})
        messages.append({"role": "tool", "name": name, "content": result})
    return "已达到最大调用步数，请缩小问题范围后重试。", trace


if __name__ == "__main__":
    def fake_model(messages: list[dict]) -> dict:
        if len(messages) == 1:
            return {"tool_call": {"name": "get_version", "args": {"service": "auth"}}}
        return {"content": f"已确认：{messages[-1]['content']}"}

    answer, trace = run_agent_loop(
        "auth 服务当前版本是多少？",
        model=fake_model,
        tools={"get_version": lambda service: f"{service}=2.4.1"},
    )
    assert answer == "已确认：auth=2.4.1" and trace == ["step=1:get_version"]
    print(answer, trace)
~~~

## 验收标准

1. 运行 `python3 native_loop.py`，验证首轮触发工具、次轮收敛答案的轨迹输出。
2. 构造一个始终返回 `tool_call` 的 `loop_model`，验证循环会在 `max_steps` 处安全熔断。
