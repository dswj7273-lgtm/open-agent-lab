## 向量化用于检索

Embedding 模型把文本表示成定长向量。检索器可用相似度把语义接近的文本排在前面。入库和查询使用同一模型及相同的文本预处理约定。切换模型时提前计划重建向量索引。

~~~python
# 生产环境接入真实 Embedding 模型（或本地 SentenceTransformers / OpenAI 兼容接口）
vector = embedding_client.embed("数据库连接池耗尽如何排查")
print("向量维度：", len(vector))
~~~

### 余弦相似度

归一化向量后的点积等于余弦相似度。只有向量范数非零时公式才有定义。

$$
\operatorname{cos}(a,b)=\frac{a\cdot b}{\lVert a\rVert\lVert b\rVert}
$$

## 实战任务

选取十段故障排查材料。为同一场景写三种问法，再加入三条相似字面词但意图不同的查询。比较前三个命中结果，记下相似度高但主题错误的样例。

## 面试复盘

如果升级向量模型，新旧向量的维数相同，是否可以直接混用？解释答案并给出平滑迁移步骤。
