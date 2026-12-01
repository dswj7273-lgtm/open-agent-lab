## 用后端心智快速上手现代 Python

有 Java 或其他后端语言基础时，不必从头系统背完 Python 全部语法再写 Agent。抓住下面 4 组对应关系，当天就能写出可维护的工程代码：

| 工程能力 | Java / Spring 常见工具 | Python 现代事实标准 | 在 Agent 开发中的作用 |
| --- | --- | --- | --- |
| 包与环境管理 | Maven / Gradle + JDK | **`uv` + `pyproject.toml` + `.venv`** | 极速解析依赖、锁版本与虚拟环境隔离 |
| 数据模型与校验 | `record` + Bean Validation | **Type Hints + Pydantic v2** | 结构化输出、Tool Schema、请求响应校验 |
| 异步与网络请求 | `CompletableFuture` / WebClient | **`async/await` + `httpx` + FastAPI** | 并发调用工具、MCP 异步通信、SSE 流式接口 |
| 测试与代码规范 | JUnit + Checkstyle | **`pytest` + `ruff`** | 离线 Mock 测试、回归评测与静态检查 |

## 最小工程模板与离线验证

下面用纯标准库演示与 Pydantic / LangGraph 一脉相承的**类型注解 + `TypedDict` + `async/await` 并发调用**模式。保存为 `fast_track.py` 并运行：

~~~python
from __future__ import annotations

import asyncio
from dataclasses import dataclass
from typing import TypedDict


class AgentState(TypedDict):
    query: str
    steps: list[str]


@dataclass(frozen=True)
class ToolOutput:
    source: str
    content: str


async def fetch_mock(source: str, delay: float) -> ToolOutput:
    await asyncio.sleep(delay)
    return ToolOutput(source=source, content=f"{source} 返回证据")


async def run_parallel(state: AgentState) -> list[ToolOutput]:
    tasks = [fetch_mock("docs", 0.01), fetch_mock("tickets", 0.01)]
    return await asyncio.gather(*tasks)


if __name__ == "__main__":
    results = asyncio.run(run_parallel({"query": "超时排查", "steps": []}))
    assert [item.source for item in results] == ["docs", "tickets"]
    print("Python 异步并发与类型模型验证通过:", results)
~~~

生产环境初始化项目常用两条命令：

~~~bash
uv init my-agent && cd my-agent
uv add fastapi httpx pydantic pytest
~~~

## 验收标准

1. 运行 `python3 fast_track.py`，确认两个异步任务并发完成且返回顺序一致。
2. 对比 Java `record` 与 Python `@dataclass(frozen=True)` / Pydantic `BaseModel`，说出何时只需静态类型提示，何时必须在接口边界做运行时校验。
