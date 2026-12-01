import {
  AlertTriangle, ArrowDownToLine, CheckCircle2, Eraser, FileCode2, LoaderCircle, Play, Plus, RotateCcw,
  Terminal, Trash2, X, XCircle,
} from 'lucide-react'
import { useEffect, useState, type KeyboardEvent } from 'react'
import { useLocation } from 'react-router-dom'
import { api, errorMessage, post, saveFile, useResource } from './api'
import { PageTitle } from './components/ui'
import type { PythonRunResult, PythonRunnerStatus } from './types'

const STORAGE_KEY = 'oal-python-playground-v1'
const SAFE_FILE = /^[a-zA-Z0-9_][a-zA-Z0-9._-]{0,63}$/

export async function runPython(code: string, files?: Record<string, string>) {
  return api<PythonRunResult>('/playground/python', post({ code, files }))
}

export function handleCodeKeyDown(
  event: KeyboardEvent<HTMLTextAreaElement>,
  value: string,
  onChange: (next: string) => void,
  onRun: () => void,
) {
  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
    event.preventDefault()
    onRun()
    return
  }
  if (event.key === 'Tab') {
    event.preventDefault()
    const target = event.currentTarget
    const start = target.selectionStart
    const end = target.selectionEnd
    const next = value.slice(0, start) + '    ' + value.slice(end)
    onChange(next)
    requestAnimationFrame(() => {
      target.selectionStart = target.selectionEnd = start + 4
    })
  }
}

export function PythonOutput({
  result,
  error,
  running,
}: {
  result?: PythonRunResult
  error?: string
  running: boolean
}) {
  if (running) {
    return (
      <div className="run-output run-loading" role="status">
        <LoaderCircle size={16} className="spin" /> 正在隔离环境中执行 Python 脚本…
      </div>
    )
  }
  if (error) {
    return (
      <div className="run-output run-error-box" role="alert">
        <XCircle size={16} /> <span>{error}</span>
      </div>
    )
  }
  if (!result) {
    return (
      <div className="run-output run-empty">
        点击「运行」或按 <code>⌘/Ctrl + Enter</code> 查看输出（纯标准库隔离执行，单次限时 5 秒）。
      </div>
    )
  }
  const ok = !result.timedOut && result.exitCode === 0
  return (
    <div className="run-output">
      <div className="run-meta">
        <span className={'chip ' + (result.timedOut ? 'orange' : ok ? 'green' : 'danger')}>
          {result.timedOut ? <AlertTriangle size={13} /> : ok ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
          {result.timedOut ? '执行超时' : ok ? '运行成功' : '运行失败'}
        </span>
        <span className="muted">退出码 {result.exitCode}</span>
        <span className="muted">{result.durationMs} ms</span>
        {result.pythonVersion && <span className="muted">{result.pythonVersion}</span>}
      </div>
      {result.truncated && (
        <div className="run-warning">输出超过 64 KB 上限，已自动截断。</div>
      )}
      {result.stdout && <pre className="run-stdout">{result.stdout}</pre>}
      {result.stderr && <pre className="run-stderr">{result.stderr}</pre>}
      {!result.stdout && !result.stderr && (
        <div className="muted run-none">程序已结束，无标准输出。</div>
      )}
    </div>
  )
}

type Preset = {
  id: string
  label: string
  code: string
  files?: Record<string, string>
}

const PRESETS: Preset[] = [
  {
    id: 'blank',
    label: '空白脚本',
    code: 'import sys\n\nprint("Hello, open-agent-lab!", sys.version.split()[0])\n',
  },
  {
    id: 'prompt-regression',
    label: 'Prompt 回归测试',
    code: `from __future__ import annotations

import json

ALLOWED = {"账号", "部署", "性能", "其他"}

FIXTURE_RUN = [
    {"id": "case-1", "expected": "部署", "raw": '{"category":"部署","reason":"发版后端口占用导致启动失败"}'},
    {"id": "case-2", "expected": "其他", "raw": '{"category":"其他","reason":"缺少具体现象与报错日志"}'},
    {"id": "case-3", "expected": "性能", "raw": '{"category":"账号","reason":"提到登录后出现问题"}'},
    {"id": "case-4", "expected": "其他", "raw": "这里不是合法JSON"},
]


def evaluate(cases: list[dict]) -> dict[str, int]:
    stats = {"total": len(cases), "format_ok": 0, "biz_ok": 0, "format_err": 0, "biz_err": 0}
    for item in cases:
        try:
            obj = json.loads(item["raw"])
            cat = obj.get("category")
            reason = obj.get("reason")
            if cat not in ALLOWED or not isinstance(reason, str) or not reason.strip():
                raise ValueError("字段或枚举不合法")
            stats["format_ok"] += 1
        except Exception as exc:
            stats["format_err"] += 1
            print(f"[格式错误] {item['id']}: {exc}")
            continue
        if cat == item["expected"]:
            stats["biz_ok"] += 1
        else:
            stats["biz_err"] += 1
            print(f"[业务错误] {item['id']}: 预期={item['expected']} 实际={cat}")
    return stats


summary = evaluate(FIXTURE_RUN)
print(f"汇总: 总数={summary['total']} 格式通过={summary['format_ok']}/{summary['total']} 业务准确={summary['biz_ok']}/{summary['total']}")
`,
  },
  {
    id: 'sse-events',
    label: 'SSE 事件流解析',
    code: `from collections.abc import Iterable, Iterator


def read_events(lines: Iterable[str]) -> Iterator[tuple[str, str]]:
    event_type = ""
    data: list[str] = []
    for raw_line in lines:
        line = raw_line.rstrip("\\r\\n")
        if not line:
            if data:
                yield event_type or "message", "\\n".join(data)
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
    ": heartbeat\\n", "event: delta\\n", "data: 你好\\n", "\\n",
    "event: delta\\n", "data: ，Agent\\n", "\\n",
    "event: done\\n", "data: {}\\n", "\\n",
]
result = collect(fixture)
assert result == "你好，Agent"
print("解析结果:", result)
`,
  },
  {
    id: 'native-loop',
    label: '原生 Agent Loop（离线 Mock）',
    code: `from __future__ import annotations

from collections.abc import Callable


def run_agent_loop(
    question: str,
    model: Callable[[list[dict]], dict],
    tools: dict[str, Callable[..., str]],
    max_steps: int = 4,
) -> tuple[str, list[str]]:
    messages = [{"role": "user", "content": question}]
    trace: list[str] = []
    for step in range(1, max_steps + 1):
        reply = model(messages)
        tool_call = reply.get("tool_call")
        if not tool_call:
            return reply["content"], trace
        name = tool_call["name"]
        args = tool_call.get("args", {})
        trace.append(f"step={step}:{name}")
        result = tools[name](**args) if name in tools else f"错误：未授权工具 {name}"
        messages.append({"role": "assistant", "tool_call": tool_call})
        messages.append({"role": "tool", "name": name, "content": result})
    return "已达到最大调用步数，请缩小问题范围后重试。", trace


def fake_model(messages: list[dict]) -> dict:
    if len(messages) == 1:
        return {"tool_call": {"name": "get_version", "args": {"service": "auth"}}}
    return {"content": f"已确认：{messages[-1]['content']}"}


answer, trace = run_agent_loop(
    "auth 服务当前版本是多少？",
    model=fake_model,
    tools={"get_version": lambda service: f"{service}=2.4.1"},
)
print(answer, trace)
`,
  },
  {
    id: 'hybrid-acl',
    label: '混合检索 RRF + ACL 权限过滤',
    code: `from __future__ import annotations

from collections import defaultdict


def filter_by_acl(docs: list[dict], user_roles: set[str]) -> list[dict]:
    return [doc for doc in docs if user_roles.intersection(doc["allowed_roles"])]


def rrf_fuse(rankings: list[list[str]], k: int = 60) -> list[tuple[str, float]]:
    scores: dict[str, float] = defaultdict(float)
    for ranking in rankings:
        for rank, doc_id in enumerate(ranking, start=1):
            scores[doc_id] += 1.0 / (k + rank)
    return sorted(scores.items(), key=lambda item: (-item[1], item[0]))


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
`,
  },
  {
    id: 'multi-file-rag',
    label: '离线 RAG 检索（多文件：main.py + chunks.py + vector_search.py）',
    code: `from chunks import split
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


print("\\n".join(retrieve([1, 0])) or "证据不足")
`,
    files: {
      'chunks.py': `from dataclasses import dataclass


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
`,
      'vector_search.py': `from math import hypot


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
`,
    },
  },
]

type WorkspaceDraft = {
  presetId: string
  code: string
  files: Record<string, string>
}

function loadStoredDraft(storageKey: string, fallback: WorkspaceDraft): WorkspaceDraft {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WorkspaceDraft>
      if (typeof parsed.code === 'string') {
        return {
          presetId: typeof parsed.presetId === 'string' ? parsed.presetId : fallback.presetId,
          code: parsed.code,
          files: parsed.files && typeof parsed.files === 'object' ? parsed.files : {},
        }
      }
    }
  } catch {
    // Ignore invalid stored draft.
  }
  return fallback
}

function usePythonWorkspace(storageKey: string, initialFallback: WorkspaceDraft, incomingCode?: string) {
  const [draft, setDraft] = useState<WorkspaceDraft>(() =>
    incomingCode ? { presetId: 'custom', code: incomingCode, files: {} } : loadStoredDraft(storageKey, initialFallback),
  )
  const [activeFile, setActiveFile] = useState('main.py')
  const [newFileName, setNewFileName] = useState('')
  const [addingFile, setAddingFile] = useState(false)
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<PythonRunResult>()
  const [error, setError] = useState('')

  useEffect(() => {
    if (incomingCode) {
      setDraft({ presetId: 'custom', code: incomingCode, files: {} })
      setActiveFile('main.py')
      setResult(undefined)
      setError('')
    }
  }, [incomingCode])

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(draft))
    } catch {
      // Ignore quota errors.
    }
  }, [storageKey, draft])

  const fileList = ['main.py', ...Object.keys(draft.files)]
  const activeSource = activeFile === 'main.py' ? draft.code : (draft.files[activeFile] ?? '')

  function updateActiveSource(next: string) {
    if (activeFile === 'main.py') {
      setDraft(current => ({ ...current, code: next }))
    } else {
      setDraft(current => ({ ...current, files: { ...current.files, [activeFile]: next } }))
    }
  }

  function clearActiveSource() {
    updateActiveSource('')
    setResult(undefined)
    setError('')
  }

  function downloadActiveFile() {
    saveFile(new Blob([activeSource], { type: 'text/x-python;charset=utf-8' }), activeFile)
  }

  function applyDraft(next: WorkspaceDraft) {
    setDraft(next)
    setActiveFile('main.py')
    setResult(undefined)
    setError('')
  }

  function addHelperFile() {
    const trimmed = newFileName.trim()
    const normalized = trimmed.endsWith('.py') ? trimmed : `${trimmed}.py`
    if (!trimmed || normalized === 'main.py' || !SAFE_FILE.test(normalized) || normalized in draft.files) {
      setError('文件名不合法或已存在（仅支持字母、数字、点、下划线与短横线，且不能为 main.py）。')
      return
    }
    if (Object.keys(draft.files).length >= 8) {
      setError('最多支持 8 个辅助文件。')
      return
    }
    setDraft(current => ({
      ...current,
      files: { ...current.files, [normalized]: '# 辅助模块：' + normalized + '\n' },
    }))
    setActiveFile(normalized)
    setNewFileName('')
    setAddingFile(false)
    setError('')
  }

  function removeHelperFile(name: string) {
    setDraft(current => {
      const nextFiles = { ...current.files }
      delete nextFiles[name]
      return { ...current, files: nextFiles }
    })
    if (activeFile === name) setActiveFile('main.py')
  }

  async function execute() {
    if (!draft.code.trim()) {
      setError('main.py 不能为空，请先编写一些 Python 代码。')
      return
    }
    setRunning(true)
    setError('')
    try {
      setResult(await runPython(draft.code, draft.files))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setRunning(false)
    }
  }

  return {
    draft, activeFile, setActiveFile, fileList, activeSource, updateActiveSource, clearActiveSource,
    downloadActiveFile, applyDraft, newFileName, setNewFileName, addingFile, setAddingFile,
    addHelperFile, removeHelperFile, running, result, setResult, error, setError, execute,
  }
}

function FileTabs({ workspace }: { workspace: ReturnType<typeof usePythonWorkspace> }) {
  return (
    <div className="playground-files" role="tablist" aria-label="脚本文件">
      {workspace.fileList.map(name => (
        <div key={name} className={'file-tab' + (workspace.activeFile === name ? ' selected' : '')}>
          <button type="button" onClick={() => workspace.setActiveFile(name)}>
            <FileCode2 size={14} /> {name}
          </button>
          {name !== 'main.py' && (
            <button
              type="button"
              className="file-close"
              aria-label={`删除 ${name}`}
              onClick={() => workspace.removeHelperFile(name)}
            >
              ×
            </button>
          )}
        </div>
      ))}
      {workspace.addingFile ? (
        <form
          className="new-file-form"
          onSubmit={event => {
            event.preventDefault()
            workspace.addHelperFile()
          }}
        >
          <input
            className="field"
            autoFocus
            placeholder="helper.py"
            value={workspace.newFileName}
            maxLength={64}
            onChange={event => workspace.setNewFileName(event.target.value)}
          />
          <button className="button secondary small" type="submit">添加</button>
          <button className="button secondary small" type="button" onClick={() => workspace.setAddingFile(false)}>取消</button>
        </form>
      ) : (
        <button
          type="button"
          className="button secondary small"
          onClick={() => workspace.setAddingFile(true)}
        >
          <Plus size={14} /> 新建辅助文件
        </button>
      )}
    </div>
  )
}

export function LessonCodePanel({
  lessonId,
  lessonTitle,
  onClose,
}: {
  lessonId: string
  lessonTitle: string
  onClose: () => void
}) {
  const ws = usePythonWorkspace(`oal-lesson-code-${lessonId}`, { presetId: 'custom', code: '', files: {} })
  return (
    <aside className="panel lesson-code-pane" aria-label="手写代码练习区">
      <div className="playground-bar">
        <h2><Terminal size={16} /> 手写练习 · {lessonTitle}</h2>
        <button type="button" className="icon-button" aria-label="收起代码区" onClick={onClose}>
          <X size={17} />
        </button>
      </div>
      <FileTabs workspace={ws} />
      <textarea
        className="playground-editor lesson-code-editor"
        aria-label={`编辑 ${ws.activeFile}`}
        placeholder="# 在这里自己敲本节的 Python 练习代码，按 ⌘/Ctrl + Enter 运行"
        spellCheck={false}
        value={ws.activeSource}
        onChange={event => ws.updateActiveSource(event.target.value)}
        onKeyDown={event => handleCodeKeyDown(event, ws.activeSource, ws.updateActiveSource, ws.execute)}
      />
      <div className="playground-bar">
        <div className="playground-actions">
          <button type="button" className="button secondary small" onClick={ws.clearActiveSource} title="清空当前文件">
            <Eraser size={14} /> 清空
          </button>
          <button type="button" className="button secondary small" onClick={ws.downloadActiveFile} title="下载当前文件">
            <ArrowDownToLine size={14} /> 下载 .py
          </button>
        </div>
        <button type="button" className="button primary small" disabled={ws.running} onClick={ws.execute}>
          <Play size={14} /> {ws.running ? '运行中…' : '运行 (⌘/Ctrl+Enter)'}
        </button>
      </div>
      <PythonOutput result={ws.result} error={ws.error} running={ws.running} />
    </aside>
  )
}

export function PlaygroundPage() {
  const location = useLocation()
  const incomingCode = (location.state as { code?: string } | null)?.code
  const blankPreset = PRESETS[0]
  const ws = usePythonWorkspace(
    STORAGE_KEY,
    { presetId: blankPreset.id, code: blankPreset.code, files: { ...(blankPreset.files || {}) } },
    incomingCode,
  )
  const status = useResource<PythonRunnerStatus>('/playground/python/status')

  function applyPreset(id: string) {
    const preset = PRESETS.find(item => item.id === id)
    if (!preset) return
    ws.applyDraft({ presetId: preset.id, code: preset.code, files: { ...(preset.files || {}) } })
  }

  return (
    <div className="page">
      <PageTitle
        title="Python 实验室"
        description="自由编写并运行自己的 Python 脚本，支持多文件模块导入与课程示例一键演练。"
        action={
          <div className="playground-presets">
            {status.data?.available && (
              <span className="chip violet">
                <Terminal size={13} /> {status.data.version} · {status.data.timeoutSeconds}s 隔离沙箱
              </span>
            )}
            <select
              className="field select-field"
              aria-label="选择代码模板"
              value={ws.draft.presetId === 'custom' ? '' : ws.draft.presetId}
              onChange={event => applyPreset(event.target.value)}
            >
              <option value="" disabled>选择示例模板…</option>
              {PRESETS.map(item => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </select>
          </div>
        }
      />

      {status.data && !status.data.available && (
        <div className="error-state">
          服务端当前未检测到 Python 3 运行环境，请联系管理员在运行镜像中安装 `python3`。
        </div>
      )}

      <div className="playground-grid">
        <section className="panel playground-pane">
          <div className="playground-bar">
            <FileTabs workspace={ws} />
            <div className="playground-actions">
              <button type="button" className="button secondary small" onClick={ws.clearActiveSource} title="清空当前文件">
                <Eraser size={14} /> 清空
              </button>
              <button type="button" className="button secondary small" onClick={ws.downloadActiveFile} title="下载当前文件">
                <ArrowDownToLine size={14} /> 下载
              </button>
              {ws.draft.presetId !== 'custom' && (
                <button
                  type="button"
                  className="button secondary small"
                  onClick={() => applyPreset(ws.draft.presetId)}
                  title="恢复模板初始代码"
                >
                  <RotateCcw size={14} /> 重置
                </button>
              )}
              <button
                type="button"
                className="button primary small"
                disabled={ws.running}
                onClick={ws.execute}
              >
                <Play size={14} /> {ws.running ? '运行中…' : '运行 (⌘/Ctrl+Enter)'}
              </button>
            </div>
          </div>

          <textarea
            className="playground-editor"
            aria-label={`编辑 ${ws.activeFile}`}
            placeholder="# 在这里自己编写 Python 脚本，按 ⌘/Ctrl + Enter 运行"
            spellCheck={false}
            value={ws.activeSource}
            onChange={event => ws.updateActiveSource(event.target.value)}
            onKeyDown={event => handleCodeKeyDown(event, ws.activeSource, ws.updateActiveSource, ws.execute)}
          />
        </section>

        <section className="panel playground-pane">
          <div className="playground-bar">
            <h2><Terminal size={16} /> 运行输出</h2>
            <button
              type="button"
              className="button secondary small"
              onClick={() => {
                ws.setResult(undefined)
                ws.setError('')
              }}
            >
              <Trash2 size={14} /> 清空输出
            </button>
          </div>
          <div className="playground-output-wrap">
            <PythonOutput result={ws.result} error={ws.error} running={ws.running} />
          </div>
        </section>
      </div>
    </div>
  )
}
