## MCP：Agent 连接外部系统的标准接口

在没有标准协议之前，每个框架（LangChain、LlamaIndex、自研后端）都要为 GitHub、PostgreSQL、Jira 重复编写工具适配代码。**MCP（Model Context Protocol）** 相当于 AI 领域的 USB-C 接口，专门负责**垂直方向上“单个 Agent ↔ 外部工具与数据源”的标准化连接**。

MCP 将服务端能力抽象为三类原语：

- **Tools**：模型可调用的函数（如查询工单、执行只读 SQL），由应用控制执行权与审批。
- **Resources**：可按 URI 读取的只读上下文资源（如日志文件、配置快照、知识条目）。
- **Prompts**：服务端预置的可复用提示词模板。

## 两种主流传输方式

| 传输方式 | 适用场景 | 特点 |
| --- | --- | --- |
| **`stdio`** | 本地 CLI、IDE 助手、单机沙箱 | 主进程拉起子进程，通过标准输入输出交换 JSON-RPC |
| **`Streamable HTTP`** | 远程微服务、Kubernetes 部署 | 基于标准 HTTP POST + 可选 SSE 流，支持无状态（Stateless）横向扩展 |

## 使用 FastMCP 构建 Python MCP Server

在 Python 生态中，官方 `mcp` SDK（含 FastMCP）可以通过类型注解和装饰器快速暴露工具：

~~~python
from mcp.server.fastmcp import FastMCP

mcp = FastMCP("release-notes-service")


@mcp.tool()
def get_release_date(product: str, version: str) -> dict:
    """查询指定产品的发布日期（只读）。"""
    catalog = {("agent-runtime", "2.1.0"): "2026-08-15"}
    released_on = catalog.get((product, version))
    if not released_on:
        return {"found": False, "reason": "未找到匹配版本"}
    return {"found": True, "product": product, "version": version, "released_on": released_on}
~~~

在 Agent 客户端侧（例如 LangChain / LangGraph 应用），可通过 `langchain-mcp-adapters` 动态拉取 `tools/list` 并绑定到模型，无需在每个 Agent 服务里硬编码工具实现。

## 验收标准

1. 解释 MCP 与普通 Function Calling 的区别：为什么说 MCP 解决的是「跨客户端复用与发现协议」，而不是替代模型参数生成。
2. 指出本地调试选 `stdio`、生产微服务集群选 `Streamable HTTP (Stateless)` 的工程原因。
