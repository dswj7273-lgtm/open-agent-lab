# 数据库设计

PostgreSQL 数据库由 Flyway 初始化，表、外键和约束以 [V1 迁移](../agentpath-server/src/main/resources/db/migration/V1__learning_platform.sql) 为准。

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
