## 先做可重复的检索评估

人工标注每条查询需要的证据，再用固定排名计算 Recall@K 和 MRR@K。Recall 衡量前 K 条覆盖了多少已知相关片段，MRR 对第一条相关片段的排名取倒数后在查询间求平均。保存为 `evaluate.py`。

~~~python
from statistics import mean


def evaluate(
    judgments: dict[str, set[str]], rankings: dict[str, list[str]], k: int
) -> tuple[float, float, dict[str, set[str]]]:
    if not judgments or k < 1 or any(not expected for expected in judgments.values()):
        raise ValueError("至少需要一条查询，每条查询要有相关性标注，且 K 至少为 1")
    recalls = []
    reciprocal_ranks = []
    misses: dict[str, set[str]] = {}
    for query, expected in judgments.items():
        ranked = list(dict.fromkeys(rankings.get(query, [])))[:k]
        recalls.append(len(expected.intersection(ranked)) / len(expected))
        reciprocal_ranks.append(next(
            (1 / rank for rank, chunk_id in enumerate(ranked, 1) if chunk_id in expected), 0
        ))
        misses[query] = expected.difference(ranked)
    return mean(recalls), mean(reciprocal_ranks), misses


if __name__ == "__main__":
    judgments = {"部署失败": {"db", "config"}, "服务卡顿": {"trace"}}
    before = {"部署失败": ["noise", "db"], "服务卡顿": ["trace"]}
    after = {"部署失败": ["db", "noise"], "服务卡顿": ["trace"]}
    assert evaluate(judgments, before, 2) == (0.75, 0.75, {"部署失败": {"config"}, "服务卡顿": set()})
    assert evaluate(judgments, after, 2)[:2] == (0.75, 1.0)
    print(evaluate(judgments, after, 2))
~~~

## 把检索与原文串起来

在同一目录放入前面两节的 `vector_search.py`、`chunks.py`。下面用固定向量检索切片，再用来源信息返回证据。保存为 `mini_rag.py`。

~~~python
from chunks import split
from vector_search import top_k

sources = {"deploy": "部署失败：检查数据库连接。", "latency": "响应超时：检查请求链路。"}
chunks = [chunk for source, text in sources.items() for chunk in split(source, text, 80, 0)]
by_id = {chunk.id: chunk for chunk in chunks}
vectors = {chunks[0].id: [1, 0], chunks[1].id: [0, 1]}


def retrieve(query_vector: list[float], threshold: float = 0.8) -> list[str]:
    citations = []
    for chunk_id, score in top_k(query_vector, vectors, k=2):
        chunk = by_id[chunk_id]
        if score >= threshold:
            citations.append(f"[{chunk.source}:{chunk.start}:{chunk.end}] {chunk.text}")
    return citations


assert len(retrieve([1, 0])) == 1
assert not retrieve([-1, 0])
print("\n".join(retrieve([1, 0])) or "证据不足")
~~~

## 练习与验收

运行两个脚本，解释排序改善为何没有改变召回率。在评估脚本中加入无命中查询，核对缺失证据 ID。在检索脚本中提高阈值，验证召回为空时能够返回证据不足。向后续问答传递来源编号和片段正文，并在回答中检查引用能够对应到返回的证据。
