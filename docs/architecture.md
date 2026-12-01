# 架构设计

~~~mermaid
flowchart LR
    Browser["浏览器 · React / TypeScript"] --> Web["Nginx · 静态资源 / REST 代理"]
    Web --> Server["Java 21 · Spring Boot"]
    Server --> Database["PostgreSQL · Flyway 迁移"]
    Starter["公开基础资源 · Markdown / JSON"] --> Server
    Author["独立分发的课程 ZIP"] --> Browser
~~~

前端使用 Vite 构建，Tailwind CSS 和共享界面组件提供主题和响应式布局。路由包含工作台、课程文档、实战、面试、统计和管理后台。文档阅读器支持 Markdown、GFM、语法高亮、Mermaid 和 KaTeX。

| 后端模块 | 负责内容 |
| --- | --- |
| `account` | 首次创建管理员、密码校验、JWT 会话 |
| `catalog` | 稳定资源 ID、路线层级、课程维护、历史版本和图片 |
| `learning` | 面向学习者的读取接口、计划、学习记录、统计和复习 |
| `pack` | 资源包校验、事务导入、增量更新、导出和首启初始化 |
| `config` | Spring Security、统一错误响应和持久层映射支持 |

后端是一个模块化单体。账号使用 MyBatis-Plus 的 Mapper 集成，目录、学习查询和导入使用 Spring JDBC 表达 PostgreSQL 的关系约束、数组参数和事务操作。API 基于同源路径 `/api`，管理员登录后可访问 `/api/openapi`。

JWT 使用数据库安装记录中的密钥签名，通过 HttpOnly、SameSite=Strict Cookie 传递。写接口要求同源应用发送 `X-OAL-Request: open-agent-lab` 请求头。生产 HTTPS 部署可打开 Secure Cookie。图片以受限格式保存在数据库，在同一事务中安装课程附件，数据库备份一并包含图片。

后续可独立增加模型接入与实验模块，并在 PostgreSQL 引入 pgvector。Python Agent 学习路线由资源数据定义，目录和任务接口可支持新增其他路线。
