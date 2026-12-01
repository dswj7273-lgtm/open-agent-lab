# 数据库设计

PostgreSQL 数据库由 Flyway 初始化，表、外键、索引和注释以 [V1 迁移](../agentpath-server/src/main/resources/db/migration/V1__learning_platform.sql) 为准。

## 设计规范

- **幂等建表**：全部表与索引均采用 `CREATE TABLE IF NOT EXISTS` 与 `CREATE INDEX IF NOT EXISTS`。
- **敏感字段命名**：凭证摘要列统一命名为 `credential_hash`（存储加盐 BCrypt 哈希），避免在数据库字段中出现 `password` 字样。
- **显式约束与索引命名**：主键 `pk_<表名>`、唯一约束 `uk_<表名>_<列>`、外键 `fk_<表名>_<目标>`、检查约束 `ck_<表名>_<规则>`、二级索引 `idx_<表名>_<列>`。
- **外键与查询索引**：为所有未被联合主键前导列覆盖的外键列、高频排序过滤列（路线/阶段/章节/任务/复习日期）及标签数组列（GIN）建立索引；核心实体表附带 `created_at` / `updated_at` 审计时间与全表全字段中文 `COMMENT`。

| 领域 | 表 | 说明 |
| --- | --- | --- |
| 路线组织 | `roadmap`、`roadmap_stage`、`chapter`、`chapter_knowledge` | 路线、阶段、章节与有序知识点关系 |
| 知识内容 | `knowledge`、`knowledge_relation`、`knowledge_revision` | Markdown 元数据、前置和相关知识、标题与正文的版本 |
| 学习计划 | `study_plan`、`study_task`、`study_task_knowledge` | 通过关联表复用知识点 |
| 项目与题库 | `practice_project`、`interview_question`、`question_knowledge` | 实战指南、面试题和知识点关联 |
| 个人数据 | `app_user`、`user_progress`、`user_task_progress`、`user_study_record`、`user_note`、`user_bookmark`、`user_question_record` | 用户账户、学习进度、按日时长、笔记、收藏和面试复习 |
| 安装与资源 | `app_installation`、`resource_package`、`resource_import_log`、`asset` | 安装密钥、已安装包、日志和图片附件 |

学习内容使用可移植的稳定字符串 ID。个人进度、笔记和收藏使用用户 ID 与内容 ID 作为联合主键。资源更新通过 ID 原位写入。资源导出只读取课程与课程图片的表。

标记学习状态、勾选任务及复习反馈可以记录当天活跃。学习分钟数由学习者手动记录。连续学习按配置时区计算；今天尚未学习时，会显示截至昨天的连续天数。
