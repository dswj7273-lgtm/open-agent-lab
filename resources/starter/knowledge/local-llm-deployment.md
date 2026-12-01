## 为什么在学习与企业场景部署本地大模型

- **零边际调用成本与离线开发**：写 Agent 循环、测试结构化输出和做大量回归时，不烧云端 API 费用，断网也能验证。
- **数据隐私与合规**：企业内部代码、客户工单或涉密文档不离开内网或本机。
- **工程可控性**：可自主固定模型权重版本、上下文长度、并发槽位与前缀缓存策略。

## 主流本地推理引擎选型

| 引擎 | 适用硬件与场景 | 核心特点 |
| --- | --- | --- |
| **Ollama** | Mac（Apple Silicon）/ 个人电脑 / 单卡开发 | 一条命令拉取并运行模型，内置 OpenAI 兼容接口（默认 `11434` 端口） |
| **llama.cpp（`llama-server`）/ LM Studio** | 本地精细调参 / CPU+GPU 混合推理 | GGUF 格式生态最全，可精确控制上下文、KV Cache 量化与并行槽位 |
| **vLLM / SGLang** | Linux NVIDIA GPU 生产环境高并发服务 | 支持 PagedAttention、连续批处理、`--enable-prefix-caching` 与高吞吐 Tool Calling |

## 量化、显存估算与模型选择

开源权重通常以 `FP16/BF16`（约 2 字节/参数）发布；本地电脑常见的是 `Q4_K_M`（约 0.5–0.6 字节/参数）或 `Q8_0`（约 1 字节/参数）量化格式：

$$\text{所需显存/统一内存} \approx \text{模型权重占用} + \text{上下文 KV Cache} + \text{运行时开销（1–2 GB）}$$

- **8–16 GB 内存笔记本**：适合 7B–9B（如 Qwen3-8B）`Q4_K_M`，单并发开发与基础结构化输出够用。
- **24–32 GB 显存/统一内存**：可流畅运行 14B–32B `Q4_K_M`（Tool Calling 与 JSON 稳定性明显优于 7B 以下小模型）。
- **选型提醒**：做 Agent 实战务必选择明确支持 **Tool Calling / Structured Output** 的指令微调模型（如 Qwen3、Llama 3.x/4、DeepSeek 系列），避免用纯基座模型或过小量化模型（如 `Q2`）导致 JSON 频繁崩坏。

## 快速上手：Ollama（本地开发）与 vLLM（生产部署）

本机开发推荐使用 Ollama：

~~~bash
# 1. 拉取并交互式运行模型（示例模型名可按硬件替换）
ollama pull qwen3:8b
ollama run qwen3:8b

# 2. 启动带更大上下文窗口的后台服务（默认上下文往往较小，Agent 易被悄悄截断）
OLLAMA_CONTEXT_LENGTH=16384 ollama serve
~~~

Linux GPU 服务器生产部署推荐使用 vLLM，显式开启前缀缓存和自动工具解析：

~~~bash
vllm serve Qwen/Qwen3-8B \
  --port 8000 \
  --max-model-len 32768 \
  --enable-prefix-caching \
  --enable-auto-tool-choice \
  --tool-call-parser hermes
~~~

## 用标准 OpenAI 兼容接口接入 Python

本地推理引擎普遍兼容 `/v1/chat/completions` 协议，应用代码只需切换 `base_url` 即可在「本地模型」与「云端模型」之间无缝切换。保存为 `local_llm_check.py`：

~~~python
from __future__ import annotations

import json
import urllib.request


def build_payload(model: str, prompt: str) -> dict:
    return {
        "model": model,
        "temperature": 0,
        "messages": [
            {"role": "system", "content": "你是本地运行的技术支持助手，回答简明扼要。"},
            {"role": "user", "content": prompt},
        ],
    }


def call_local_llm(
    prompt: str,
    base_url: str = "http://127.0.0.1:11434/v1",
    model: str = "qwen3:8b",
) -> dict:
    body = json.dumps(build_payload(model, prompt), ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        f"{base_url.rstrip('/')}/chat/completions",
        data=body,
        headers={"Content-Type": "application/json", "Authorization": "Bearer local"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


if __name__ == "__main__":
    sample = build_payload("qwen3:8b", "本地部署如何防止上下文被截断？")
    assert sample["temperature"] == 0 and len(sample["messages"]) == 2
    print("请求契约构建成功:", json.dumps(sample, ensure_ascii=False))
    # 启动本地 Ollama 或 vLLM 后，取消下一行注释即可发起真实本地请求：
    # print(call_local_llm("本地部署如何防止上下文被截断？")["choices"][0]["message"]["content"])
~~~

## 常见踩坑与验收标准

- **默认上下文窗口过小**：部分本地工具默认上下文只有 `2048` 或 `4096` Token，塞入几段 RAG 片段后就会从头部悄悄丢弃 System Prompt；务必显式配置并检查服务端日志确认生效长度。
- **验收标准**：
  1. 能根据目标参数量与量化位宽估算单并发所需显存/内存，说明长上下文时 KV Cache 为什么会快速膨胀。
  2. 运行 `python3 local_llm_check.py` 验证请求体契约；在本地启动 Ollama 或 `llama-server` 后通过 `/v1/chat/completions` 成功拿到文本回复与 `usage` 用量字段。
