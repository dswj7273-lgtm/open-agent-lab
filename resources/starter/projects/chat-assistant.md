## 项目背景与需求

实现支持分段流式输出的学习助手。后端采用 Python FastAPI 暴露对话与 SSE 流接口，使用 Pydantic 校验请求响应，以 PostgreSQL 持久化会话并管理输入上下文预算，前端 React 接收增量并支持随时取消。

## 架构与技术选型

- 后端：**Python 3.11+ (`uv`)、FastAPI、httpx、Pydantic v2、PostgreSQL**
- 前端：**React、TypeScript、AbortController**
- 测试：使用确定性本地模型替身（Fake AsyncGenerator），不依赖真实 API Key 即可跑通集成测试。

## 开发任务

1. 建模会话与消息表，按 Token 预算裁剪或压缩历史窗口，保持 System Prompt 前缀稳定以利 Prompt Caching。
2. 构建同步接口和 SSE 事件契约（`delta` / `done` / `error`），关闭反向代理缓冲并在客户端断连时取消上游请求。
3. 用 React 展示发送、增量拼接、错误收敛与取消状态。

## 参考代码与知识

参阅[FastAPI 与 SSE 流式响应](/knowledge/fastapi-streaming-sse)与[Context Engineering 与 Prompt Caching](/knowledge/context-engineering)。

## 测试与验收

使用 `pytest` 与本地 SSE 夹具验证首字延迟、多行增量、流中错误、客户端取消与会话恢复。在项目 README 中记录架构、启动方式、验收命令和环境配置。
