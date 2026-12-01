# open-agent-lab

**From Backend Developer to Agent Engineer**

面向后端开发者的开源 Python Agent 学习与实战平台。用学习路线安排知识，用每日任务跟踪进度，用代码、项目和面试题验证理解。

## 快速启动

在包含本文件的目录执行：

~~~bash
docker compose up -d --build --wait
~~~

打开 [http://127.0.0.1:3080](http://127.0.0.1:3080)，在引导页创建管理员。首启自动安装公开的 Python Agent 基础资源，无需模型账号或 API Key。首次构建会下载镜像和构建依赖。

公开课程包含 8 个阶段、29 个知识点、四周学习计划、4 份实战指南和 15 道面试题，涵盖推理预算与 Context Engineering、本地大模型部署、后端转 Python 速通、FastAPI SSE 与原生 Agent Loop、现代 RAG 与 ACL 权限隔离、MCP 与 Agent Skills、LangGraph 状态编排与 HITL、AG-UI 交互、安全沙箱及 OpenTelemetry GenAI 观测评估。「每日学习」前两周的每个学习日都有一项 Python 标准库离线实操，无需模型 Key 即可直接在知识点页面内联编辑运行，或在左侧「Python 实验室」中进行多文件脚本演练。学习端也支持全文检索、个人笔记、收藏、错题复习、学习热力图与时长记录。管理员可以维护路线和计划、编辑和发布 Markdown、批量上传文档、上传图片，以及导入和导出课程包。

## 学习与维护

1. 在学习工作台打开推荐知识点，按顺序完成讲解、实战和验收。
2. 在每日学习页选择周计划和学习日，完成任务后勾选状态。
3. 在知识点页标记学习状态并保存笔记，在统计页记录实际学习时间。
4. 在内容管理页维护课程。资源 ID 在导入、更新和跨环境迁移时保持稳定。
5. 在资源管理页安装作者单独提供的完整课程包，或导出本地课程内容。

公开源码包含程序和基础学习资源。完整课程包由作者独立维护和分发。项目发布到 GitHub 后，可通过维护者提供的渠道或仓库 Discussions 咨询获取方式。支持使用 Star 关注项目。

## 文档

- [需求范围与版本计划](docs/requirements.md)
- [架构与模块边界](docs/architecture.md)
- [数据库与数据归属](docs/database.md)
- [部署、备份和验收](docs/deployment.md)
- [学习资源包规范](docs/resource-packages.md)
- [贡献指南](CONTRIBUTING.md)

程序采用 [Apache-2.0](LICENSE)。公开基础课程采用单独的[内容许可](CONTENT-LICENSE.md)。
