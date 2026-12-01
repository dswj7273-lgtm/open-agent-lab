## 用 dataclass 表达分类结果

将后端 DTO 对应成不可变数据类。类型注解便于工具检查，运行时还需要显式验证外部 JSON。保存为 `structured.py`。

> 生产项目中通常使用 **Pydantic v2**（`BaseModel` + `model_validate_json`）或结构化输出 API 直接完成校验并自动生成 JSON Schema；本节先用标准库 `dataclass` 零依赖跑通核心逻辑。

~~~python
import json
from dataclasses import dataclass

CATEGORIES = {"账号", "部署", "性能", "其他"}


@dataclass(frozen=True)
class Classification:
    category: str
    reason: str


def classify(raw: str) -> Classification:
    result = json.loads(raw)
    if not isinstance(result, dict):
        raise ValueError("输出必须是对象")
    category = result.get("category")
    reason = result.get("reason")
    if not isinstance(category, str) or category not in CATEGORIES:
        raise ValueError("分类无效")
    if not isinstance(reason, str) or not reason.strip():
        raise ValueError("缺少分类理由")
    return Classification(category, reason.strip())


if __name__ == "__main__":
    examples = [
        ('{"category":"部署","reason":"实例启动失败"}', True),
        ('{"category":"部署"}', False),
        ('{"category":"未知","reason":"未识别"}', False),
        ('not-json', False),
    ]
    for raw, expected in examples:
        try:
            classify(raw)
            passed = True
        except ValueError:
            passed = False
        assert passed == expected, raw
    print("4 条校验用例通过")
~~~

## 练习与验收

先运行 `python3 structured.py`。再将样例保存为 JSONL，每行包含 `id`、`output` 和 `expected`。逐行记录解析结果及失败原因，最后统计通过数。加入一个结构合法但分类错误的输出，比较格式校验与业务准确率。
