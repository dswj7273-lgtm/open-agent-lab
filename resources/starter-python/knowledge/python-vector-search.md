## 用固定向量验证相似度排序

用标准库实现小规模检索，观察 Embedding 和排序各自承担的工作。示例向量是手工指定的夹具。保存为 `vector_search.py`。

~~~python
from math import hypot


def cosine(left: list[float], right: list[float]) -> float:
    if not left or len(left) != len(right):
        raise ValueError("向量必须非空且维度一致")
    norm = hypot(*left) * hypot(*right)
    if not norm:
        raise ValueError("零向量没有可定义的余弦相似度")
    return sum(a * b for a, b in zip(left, right)) / norm


def top_k(
    query: list[float], documents: dict[str, list[float]], k: int
) -> list[tuple[str, float]]:
    if k < 1:
        raise ValueError("K 至少为 1")
    scores = [(doc_id, cosine(query, vector)) for doc_id, vector in documents.items()]
    return sorted(scores, key=lambda entry: (-entry[1], entry[0]))[:k]


if __name__ == "__main__":
    vectors = {"same": [1, 0], "near": [1, 1], "orthogonal": [0, 1]}
    hits = top_k([1, 0], vectors, k=3)
    assert [doc_id for doc_id, _ in hits] == ["same", "near", "orthogonal"]
    assert hits[0][1] == 1 and hits[-1][1] == 0
    print(hits)
~~~

## 练习与验收

将 K 改为 2，只保留同向和接近的文档。加入错误维度和零向量夹具，验证两者均会抛出明确异常。浮点计算结果用容差比较，尤其是涉及非整数向量时。
