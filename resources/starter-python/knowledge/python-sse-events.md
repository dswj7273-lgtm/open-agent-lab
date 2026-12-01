## 从本地夹具复现事件流

平台练习约定 `delta` 传正文增量，`done` 表示完成，`error` 表示流中错误。事件由空行分隔，同一个事件可以包含多行 `data:`。保存为 `read_stream.py`。

~~~python
from collections.abc import Iterable, Iterator


def read_events(lines: Iterable[str]) -> Iterator[tuple[str, str]]:
    event_type = ""
    data: list[str] = []
    for raw_line in lines:
        line = raw_line.rstrip("\r\n")
        if not line:
            if data:
                yield event_type or "message", "\n".join(data)
            event_type = ""
            data.clear()
            continue
        field, _, value = line.partition(":")
        value = value.removeprefix(" ")
        if field == "event":
            event_type = value
        elif field == "data":
            data.append(value)


def collect(lines: Iterable[str]) -> str:
    fragments: list[str] = []
    for kind, data in read_events(lines):
        if kind == "delta":
            fragments.append(data)
        elif kind == "done":
            return "".join(fragments)
        elif kind == "error":
            raise RuntimeError(data)
    raise EOFError("事件流在收到 done 前关闭")


fixture = [
    ": heartbeat\n", "event: delta\n", "data: 你好\n", "\n",
    "event: delta\n", "data: ，Agent\n", "\n",
    "event: done\n", "data: {}\n", "\n",
]
assert collect(fixture) == "你好，Agent"
print(collect(fixture))
~~~

## 练习与验收

加入一个含两行 `data:` 的增量事件，验证结果保留换行。把 `done` 改成 `error` 并加入错误描述，确认错误不会被拼入正文。移除最后的完成事件，验证调用方能够识别断流。

这个示例使用已解码的 UTF-8 文本行，覆盖本练习的事件契约。浏览器重连与 `id`、`retry` 字段可参照 [WHATWG 的 SSE 规范](https://html.spec.whatwg.org/multipage/server-sent-events.html#event-stream-interpretation)。
