## 把原文位置送进检索索引

每个切片保存来源、起止位置和正文。这里使用 Python 字符索引，区间为左闭右开。保存为 `chunks.py`。

~~~python
from dataclasses import dataclass


@dataclass(frozen=True)
class Chunk:
    source: str
    start: int
    end: int
    text: str

    @property
    def id(self) -> str:
        return f"{self.source}:{self.start}:{self.end}"


def split(source: str, text: str, size: int, overlap: int) -> list[Chunk]:
    if not 0 <= overlap < size:
        raise ValueError("重叠长度须小于窗口长度")
    chunks: list[Chunk] = []
    for start in range(0, len(text), size - overlap):
        end = min(start + size, len(text))
        chunks.append(Chunk(source, start, end, text[start:end]))
        if end == len(text):
            break
    return chunks


if __name__ == "__main__":
    original = "确认配置文件已加载，再查看数据库连接日志。"
    chunks = split("runbook", original, size=8, overlap=2)
    assert all(item.text == original[item.start:item.end] for item in chunks)
    assert chunks[0].end - chunks[1].start == 2
    assert chunks[-1].end == len(original)
    print(chunks)
~~~

## 练习与验收

加入第二份原文，通过来源索引和偏移重建任意一段结果。测试空文本和重叠等于窗口长度两个边界。实际系统还需要记录文档版本。若使用字节或 Token 偏移，需要在索引与展示端约定相同的计量单位。
