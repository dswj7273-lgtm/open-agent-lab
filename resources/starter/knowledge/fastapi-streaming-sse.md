## 生命周期与异步 SSE

在 Python Agent 后端中，**FastAPI + `StreamingResponse`** 是暴露大模型流式输出的标准方式。服务通过异步生成器（`AsyncGenerator`）持续产出符合协议的 SSE 事件，并在客户端断开或超时时及时终止上游模型/工具任务。

~~~python
import asyncio
import json
from collections.abc import AsyncIterator
from fastapi import FastAPI, Request
from fastapi.responses import StreamingResponse

app = FastAPI()


def format_sse(event: str, payload: dict) -> str:
    data = json.dumps(payload, ensure_ascii=False)
    return f"event: {event}\ndata: {data}\n\n"


@app.post("/chat/stream")
async def chat_stream(request: Request) -> StreamingResponse:
    async def event_generator() -> AsyncIterator[str]:
        try:
            for seq, chunk in enumerate(["正在检索", "文档证据，", "请稍候。"], start=1):
                if await request.is_disconnected():
                    return
                yield format_sse("delta", {"seq": seq, "text": chunk})
                await asyncio.sleep(0.05)
            yield format_sse("done", {"finish_reason": "stop"})
        except Exception as exc:
            yield format_sse("error", {"message": str(exc)})

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
~~~

## 关键工程细节

- **关闭反向代理缓冲**：Nginx 默认可能缓冲响应体导致前端“卡住后一次性吐出”，加上 `X-Accel-Buffering: no` 并在 Nginx 配置关闭 `proxy_buffering`。
- **流中错误传递**：一旦响应头和状态码 `200` 发出，后续异常不能再改 HTTP 状态码，必须通过 `event: error` 通知前端收敛状态。
- **取消传播**：检测 `request.is_disconnected()` 或在外部 `async with` 作用域内取消上游 `httpx` / 模型流，避免用户关闭页面后后端继续烧 Token。

## 验收标准

1. 为上述契约补齐 `request_id` 与顺序号 `seq`，说明前端如何防止跨会话的过期事件污染新对话。
2. 用本地 SSE 客户端模拟三种场景：正常 `done`、流中 `error` 以及客户端中途断开连接。
