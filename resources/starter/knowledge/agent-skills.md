## MCP 解决“能连什么”，Skills 解决“怎么做好”

在企业落地中，光把 50 个 MCP 工具塞给模型往往效果很差——模型不知道先调哪个、参数有哪些隐含业务约定，而且庞大的工具 Schema 会瞬间占满上下文窗口。**Agent Skills（`SKILL.md` / `AGENTS.md`）** 正是为了把“操作规程（SOP）”模块化而出现的标准层：

| 维度 | MCP（连接层） | Agent Skills（过程层） |
| --- | --- | --- |
| **核心职责** | 标准化工具、数据与资源访问 | 封装领域 SOP、工作流步骤、脚本与边界约束 |
| **载体形式** | MCP Server 进程 / HTTP 接口 | 包含 `SKILL.md`、参考文档与辅助脚本的目录 |
| **工程治理** | 接口契约、权限与传输安全 | 像代码一样做 Git 版本管理、Review 与回归测试 |

## 渐进式披露（Progressive Disclosure）

为了避免一启动就把几十个 Skill 全文和几百个工具定义一次性塞入 System Prompt，现代 Agent 遵循**渐进式披露**：

1. **启动索引层**：仅向上下文注入轻量的 Skill 名称与一句话触发条件（几十字节/个），或只注入一个「工具检索器（Tool Search）」。
2. **按需加载层**：当用户意图命中某个 Skill（如“排查 Kubernetes Pod 失败”）时，Agent 再按需读取对应的 `SKILL.md` 完整步骤和关联参考文件。
3. **脚本卸载**：把确定性的文本清洗、日志解析写成 Skill 目录下的 Python 脚本，让 Agent 直接执行脚本拿摘要，而不是把 2 万行日志直接吞进上下文。

~~~text
skills/
└── incident-triage/
    ├── SKILL.md          # 元数据 + 触发条件 + 排查 SOP
    ├── scripts/
    │   └── parse_log.py  # 确定性日志提取脚本
    └── references/
        └── error_codes.md
~~~

## 验收标准

1. 说明为什么把 100 个工具 Schema 全部放进每次请求的 System Prompt 会同时伤害准确率、延迟和 Prompt Caching 命中率。
2. 将一段 800 字的“工单升级排查规范”拆成「触发索引（2 行）+ `SKILL.md` 正文」，设计按需读取流程。
