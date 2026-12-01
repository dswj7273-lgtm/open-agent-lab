## 为什么纯向量检索在企业场景不够用

1. **专有名词与错误码敏感**：`ORA-12154`、`v2.1.0-rc3` 等精确标识符在纯语义向量里容易被模糊成相似词，需要 **BM25 关键词检索 + 向量检索** 互补。
2. **权限越权风险（致命问题）**：如果把全公司文档混在同一个向量表里，先召回 Top-K 再过滤权限，可能漏掉用户有权限的片段，甚至让无权限片段进入上下文造成数据泄露。

## 混合检索与 RRF 融合

**Reciprocal Rank Fusion（RRF）** 不依赖不同检索通道分数的量纲是否一致，只需按排名位置融合：

$$
\operatorname{RRF}(d)=\sum_{r \in R}\frac{1}{k + \operatorname{rank}_r(d)}
$$

下面用标准库演示 **检索前 ACL 权限过滤 + RRF 融合**。保存为 `hybrid_acl.py`：

~~~python
from __future__ import annotations

from collections import defaultdict


def filter_by_acl(docs: list[dict], user_roles: set[str]) -> list[dict]:
    return [doc for doc in docs if user_roles.intersection(doc["allowed_roles"])]


def rrf_fuse(rankings: list[list[str]], k: int = 60) -> list[tuple[str, float]]:
    scores: dict[str, float] = defaultdict(float)
    for ranking in rankings:
        for rank, doc_id in enumerate(ranking, start=1):
            scores[doc_id] += 1.0 / (k + rank)
    return sorted(scores.items(), key=lambda item: (-item[1], item[0]))


if __name__ == "__main__":
    corpus = [
        {"id": "pub-runbook", "allowed_roles": {"support", "admin"}},
        {"id": "sec-secret", "allowed_roles": {"admin"}},
    ]
    visible_ids = {doc["id"] for doc in filter_by_acl(corpus, {"support"})}
    bm25_hits = [doc_id for doc_id in ["sec-secret", "pub-runbook"] if doc_id in visible_ids]
    vector_hits = [doc_id for doc_id in ["pub-runbook"] if doc_id in visible_ids]
    fused = rrf_fuse([bm25_hits, vector_hits])
    assert [doc_id for doc_id, _ in fused] == ["pub-runbook"]
    print("ACL 过滤 + RRF 融合结果:", fused)
~~~

## 进阶：Agentic RAG 与复杂文档

- **检索前过滤（Pre-filtering）**：在 PostgreSQL/pgvector 或向量库查询条件中直接附带 `tenant_id` 与 `role` 过滤，严禁把未授权切片送进模型 Prompt。
- **Agentic RAG**：不再对每个问题固定塞一次 Top-K，而是由 Agent 决定是否检索、如何改写查询（Query Rewrite）、以及证据不足时是否换关键词多跳追查。
- **复杂文档解析**：技术手册常含 Markdown 表格、YAML 配置和架构图，切分时应保留完整表格与标题层级，避免把表头和表体切碎。

## 验收标准

1. 运行 `python3 hybrid_acl.py`，验证普通 `support` 角色无法召回 `sec-secret`。
2. 用一个既在 BM25 排第 2、又在向量检索排第 1 的文档，验证 RRF 融合后的名次变化。
