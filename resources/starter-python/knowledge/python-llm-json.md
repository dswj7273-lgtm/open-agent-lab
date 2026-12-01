## 准备练习环境

使用 Python 3.10 或更新版本。在练习目录创建虚拟环境，然后直接调用其中的 Python。

~~~bash
python3 -m venv .venv
.venv/bin/python --version
~~~

Windows PowerShell 可使用 `.venv\Scripts\python.exe`。本节和后续示例均可用标准库离线运行。

## 用同一份 JSON 契约理解 Java 和 Python

Java 中常用 DTO 表达请求和应答。在 Python 中，可以先用字典和列表构造相同结构，再在边界上补充校验。保存为 `llm_json.py`。

~~~python
import json

request = {
    "model": "local-example",
    "messages": [
        {"role": "system", "content": "你是技术支持助手。"},
        {"role": "user", "content": "服务启动失败，先查什么？"},
    ],
}
fixture = '{"text":"先检查启动日志。","usage":{"input_tokens":19,"output_tokens":9}}'

response = json.loads(fixture)
usage = response["usage"]
print(json.dumps(request, ensure_ascii=False))
print(response["text"], usage["input_tokens"] + usage["output_tokens"])
~~~

运行 `.venv/bin/python llm_json.py`。这里的响应字段和 Token 数是本地练习数据。接入真实服务时，按服务的响应契约读取用量。

## 练习与验收

- 加一条用户消息，确认数组顺序与发送顺序一致。
- 将两条请求每条写成一行 JSON，再逐行用 `json.loads` 读回。用这一格式保存后续 Prompt 回归样例。
- 原始样例应打印可读的中文请求正文，并输出 `先检查启动日志。 28`。

参考 [Python 虚拟环境教程](https://docs.python.org/3/tutorial/venv.html)和 [json 标准库](https://docs.python.org/3/library/json.html)。
