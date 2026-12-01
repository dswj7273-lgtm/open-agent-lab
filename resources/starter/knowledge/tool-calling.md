## 工具调用的边界

模型依据工具名称、描述和 JSON Schema 构造调用建议。应用层必须校验工具名、参数结构、访问权限和预算上限，执行工具后再返回结构化结果。先练习纯计算和读取只读资料的工具，避免一上来把写操作直接暴露给模型。

~~~python
from __future__ import annotations

from dataclasses import dataclass
from typing import Optional


@dataclass(frozen=True)
class ReleaseRequest:
    product: str
    version: str


@dataclass(frozen=True)
class ReleaseInfo:
    found: bool
    version: str
    released_on: Optional[str] = None
    note: str = ""


RELEASES = {
    ("agent-runtime", "2.1.0"): "2026-08-15",
}


def lookup_release(req: ReleaseRequest) -> ReleaseInfo:
    if len(req.product) > 64 or len(req.version) > 32:
        raise ValueError("参数长度超限")
    released_on = RELEASES.get((req.product, req.version))
    if not released_on:
        return ReleaseInfo(found=False, version=req.version, note="未找到对应版本记录")
    return ReleaseInfo(found=True, version=req.version, released_on=released_on)
~~~

生产代码中可使用 Pydantic `BaseModel` 声明 `ReleaseRequest`，框架会自动生成 JSON Schema 并验证字段范围、正则与枚举。

## 实战设计

实现一个只读的版本查询工具，输入产品名和版本，返回发布日期与引用链接。处理版本不存在、参数过长和查询超时。为单次运行限制最大调用次数（如 `max_tool_calls = 5`），保留入参、出参及耗时用于复盘。

## 验收

同一问题运行三次，记录调用的参数和结果。添加一条工具返回 `found=False` 的测试，确认模型能明确说明信息不足，而不是编造发布日期。
