# 学习资源包格式 v1

资源包是一个 ZIP，`manifest.json` 位于根目录。索引按类型组织，Markdown 文件名采用索引中的稳定资源 ID。可先从「资源管理」导出一个包，再参照其字段制作增量包。

~~~text
manifest.json
roadmaps/roadmaps.json
roadmaps/stages.json
chapters/chapters.json
knowledge/knowledge.json
knowledge/embedding-basics.md
study-plans/plans.json
study-plans/tasks.json
interview-questions/questions.json
projects/projects.json
projects/chat-assistant.md
assets/diagram.png
~~~

~~~json
{
  "packageId": "open-agent-lab-java-full",
  "name": "Java Agent 全栈学习资源",
  "version": "1.0.0",
  "edition": "full",
  "language": "zh-CN",
  "schemaVersion": 1,
  "author": "open-agent-lab",
  "description": "完整课程和实战项目资料"
}
~~~

## 制作与更新

- 使用 `starter`、`full` 或 `custom` 标识版本类型。版本号由三个非负整数构成。
- 以索引数组逐项描述内容。知识点和项目的 Markdown 使用 UTF-8 编码。示例字段可在 [starter 资源目录](../resources/starter/)中查看。
- 更新资源时保留资源 ID。发布增量时提高版本号，携带有变化的内容条目及其当前关联即可。未包含的条目会保留。条目引用可指向数据库中已有的内容。
- 内置的 [Python 补充课](../resources/starter-python/)复用基础课程的章节和周计划。应用按依赖顺序首次安装这两个资源包，已有实例升级时会补装缺少的包。
- Markdown 图片可写为 `![标注](assets/diagram.png)`。同名图片会由新资源内容更新，需保留多个版本时请使用不同文件名。
- ZIP 最大 16 MB，解压总量最大 48 MB，最多 1,500 个条目。图片支持 PNG、JPEG、GIF 和 WebP，单文件最大 3 MB。资源路径只能包含英文字母、数字、点、下划线、短横线及斜杠。
- 同一包 ID 和版本且内容相同，导入记录会显示跳过。相同版本的不同内容应升级版本号。导入失败时回滚目录变更并写入失败记录。
- 将完整学习资源保存在独立目录或私有仓库。公开镜像构建只读取 starter，ZIP 不应进入公开仓库。完整资料的使用规则由作者随包提供。
